const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/$/, '');

const REQUEST_TIMEOUT_MS = 25000;
const QUIZ_TIMEOUT_MS = 35000;
const INDEX_BATCH_TIMEOUT_MS = 30000;
const INDEX_FINALIZE_TIMEOUT_MS = 90000;
const INDEX_BATCH_SIZE = 80;

async function postJsonWithTimeout(
  endpointPath,
  body,
  { timeoutMs, signal, timeoutMessage, defaultErrorMessage }
) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const requestStart = performance.now();
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (timedOut) {
        const timeoutErr = new Error(timeoutMessage);
        timeoutErr.code = 'CLIENT_TIMEOUT';
        throw timeoutErr;
      }
      const cancelErr = new Error('Request cancelled.');
      cancelErr.code = 'REQUEST_CANCELLED';
      throw cancelErr;
    }

    throw new Error(
      `Unable to connect to the backend server (${API_BASE_URL}). Ensure the Express server is running and try again.`
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The backend server returned an unreadable response.');
  }

  if (!response.ok || !payload?.success) {
    const err = new Error(
      payload?.error || `${defaultErrorMessage} (status ${response.status}).`
    );
    err.code = payload?.code || `HTTP_${response.status}`;
    throw err;
  }

  const clientDurationMs = Math.round(performance.now() - requestStart);

  return {
    ...payload.data,
    clientDurationMs,
  };
}

const HEALTH_CHECK_MAX_TIMEOUT_MS = 45000;
const HEALTH_CHECK_ATTEMPT_TIMEOUT_MS = 15000;
const HEALTH_CHECK_MAX_ATTEMPTS = 3;
const HEALTH_CHECK_RETRY_DELAY_MS = 2500;
const HEALTH_CHECK_SLOW_THRESHOLD_MS = 2000;

/**
 * Check backend server health and Gemini configuration status.
 * Uses bounded retries within a maximum 45-second window to tolerate Render cold starts.
 */
export async function checkServerHealth({
  signal,
  onStatusChange,
  totalTimeoutMs = HEALTH_CHECK_MAX_TIMEOUT_MS,
  attemptTimeoutMs = HEALTH_CHECK_ATTEMPT_TIMEOUT_MS,
  maxAttempts = HEALTH_CHECK_MAX_ATTEMPTS,
  retryDelayMs = HEALTH_CHECK_RETRY_DELAY_MS,
} = {}) {
  const effectiveBudgetMs = Math.max(
    1000,
    Math.min(HEALTH_CHECK_MAX_TIMEOUT_MS, Number(totalTimeoutMs) || HEALTH_CHECK_MAX_TIMEOUT_MS)
  );
  const safeMaxAttempts = Math.max(1, Math.min(5, Math.trunc(maxAttempts) || 1));
  const startTime = performance.now();
  const deadline = startTime + effectiveBudgetMs;

  let attemptsTried = 0;
  let lastErrorMessage = '';

  for (let attempt = 1; attempt <= safeMaxAttempts; attempt += 1) {
    if (signal?.aborted) {
      const cancelErr = new Error('Health check cancelled.');
      cancelErr.code = 'REQUEST_CANCELLED';
      throw cancelErr;
    }

    const remainingMs = Math.floor(deadline - performance.now());
    if (remainingMs <= 0) {
      break;
    }

    attemptsTried = attempt;

    if (attempt > 1 && typeof onStatusChange === 'function') {
      onStatusChange({
        state: 'waking',
        attempt,
        maxAttempts: safeMaxAttempts,
      });
    }

    const perAttemptMs = Math.max(500, Math.min(attemptTimeoutMs, remainingMs));
    const attemptController = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => attemptController.abort();
    if (signal) {
      if (signal.aborted) {
        attemptController.abort();
      } else {
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const attemptTimerId = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, perAttemptMs);

    const slowTimerId =
      attempt === 1 && typeof onStatusChange === 'function'
        ? setTimeout(() => {
            if (!signal?.aborted && !attemptController.signal.aborted) {
              onStatusChange({
                state: 'waking',
                attempt: 1,
                maxAttempts: safeMaxAttempts,
              });
            }
          }, Math.min(HEALTH_CHECK_SLOW_THRESHOLD_MS, Math.max(200, perAttemptMs - 100)))
        : null;

    let response = null;
    try {
      response = await fetch(`${API_BASE_URL}/api/health`, {
        signal: attemptController.signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        const cancelErr = new Error('Health check cancelled.');
        cancelErr.code = 'REQUEST_CANCELLED';
        throw cancelErr;
      }
      lastErrorMessage = timedOut
        ? `Health check attempt ${attempt} timed out while waiting for the AI server.`
        : error instanceof Error && error.message
          ? error.message
          : `Unable to reach ${API_BASE_URL}.`;
    } finally {
      clearTimeout(attemptTimerId);
      if (slowTimerId !== null) {
        clearTimeout(slowTimerId);
      }
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }

    if (response) {
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (response.ok && payload && typeof payload === 'object') {
        return payload;
      }

      lastErrorMessage =
        payload?.error ||
        `Server responded with HTTP ${response.status} while waking up.`;
    }

    if (attempt < safeMaxAttempts) {
      const remainingBeforeWait = Math.floor(deadline - performance.now());
      if (remainingBeforeWait <= 250) {
        break;
      }
      if (typeof onStatusChange === 'function') {
        onStatusChange({
          state: 'waking',
          attempt: attempt + 1,
          maxAttempts: safeMaxAttempts,
        });
      }
      const waitMs = Math.min(retryDelayMs, remainingBeforeWait);
      await sleepWithAbort(waitMs, signal);
    }
  }

  const elapsedSeconds = Math.max(
    1,
    Math.round((performance.now() - startTime) / 1000)
  );
  const finalError = new Error(
    `Cannot reach the VIDYA BRIDGE AI server (${API_BASE_URL}) after ${attemptsTried} ${
      attemptsTried === 1 ? 'attempt' : 'attempts'
    } (${elapsedSeconds}s).${lastErrorMessage ? ` (${lastErrorMessage})` : ''} Click Retry Connection or start the local Express server.`
  );
  finalError.code = 'BACKEND_UNAVAILABLE';
  throw finalError;
}

/**
 * Index chunked document on the backend in manageable batches,
 * skipping redundant indexing when the same documentId is already indexed.
 */
export async function indexDocumentInBatches({ document, onProgress, signal }) {
  if (!document || !document.documentId || !Array.isArray(document.chunks)) {
    throw new Error('Document chunks are missing for indexing.');
  }

  if (document.chunks.length === 0) {
    throw new Error('No text chunks are available to index.');
  }

  if (typeof onProgress === 'function') {
    onProgress({
      phase: 'indexing',
      percent: 94,
      message: 'Checking backend document index...',
    });
  }

  const startResult = await postJsonWithTimeout(
    '/api/documents/index/start',
    {
      documentId: document.documentId,
      fileName: document.fileName,
      totalPages: document.totalPages,
      totalChunks: document.chunks.length,
    },
    {
      timeoutMs: INDEX_BATCH_TIMEOUT_MS,
      signal,
      timeoutMessage: 'Timed out while starting document indexing.',
      defaultErrorMessage: 'Failed to start document indexing',
    }
  );

  if (startResult.alreadyIndexed && startResult.index) {
    if (typeof onProgress === 'function') {
      onProgress({
        phase: 'indexing',
        percent: 100,
        message: 'Document already indexed — reused existing index.',
      });
    }
    return {
      ...startResult.index,
      reusedExisting: true,
    };
  }

  const totalChunks = document.chunks.length;
  for (let i = 0; i < totalChunks; i += INDEX_BATCH_SIZE) {
    const batch = document.chunks.slice(i, i + INDEX_BATCH_SIZE);
    await postJsonWithTimeout(
      '/api/documents/index/batch',
      {
        documentId: document.documentId,
        chunks: batch,
      },
      {
        timeoutMs: INDEX_BATCH_TIMEOUT_MS,
        signal,
        timeoutMessage: 'Timed out while uploading document chunks.',
        defaultErrorMessage: 'Failed to upload chunk batch',
      }
    );

    const uploaded = Math.min(totalChunks, i + batch.length);
    if (typeof onProgress === 'function') {
      const percent = 94 + Math.round((uploaded / totalChunks) * 4);
      onProgress({
        phase: 'indexing',
        percent,
        message: `Uploaded ${uploaded.toLocaleString()} of ${totalChunks.toLocaleString()} text chunks...`,
      });
    }
  }

  if (typeof onProgress === 'function') {
    onProgress({
      phase: 'indexing',
      percent: 99,
      message: 'Building retrieval index (BM25 + embeddings)...',
    });
  }

  const finalized = await postJsonWithTimeout(
    '/api/documents/index/finalize',
    { documentId: document.documentId },
    {
      timeoutMs: INDEX_FINALIZE_TIMEOUT_MS,
      signal,
      timeoutMessage: 'Timed out while finalizing the document index.',
      defaultErrorMessage: 'Failed to finalize document index',
    }
  );

  return {
    ...finalized,
    reusedExisting: false,
  };
}

/**
 * Send a student question to POST /api/tutor using the indexed documentId
 * (automatically re-indexing once if the backend restarted and lost its temporary index).
 */
export async function askTutor({
  question,
  language,
  level,
  studyDocument,
  includeDocument = true,
  onIndexRecovered,
  signal,
}) {
  const buildBody = () => {
    const payload = { question, language, level };
    if (includeDocument && studyDocument?.documentId) {
      payload.documentId = studyDocument.documentId;
    }
    return payload;
  };

  try {
    return await postJsonWithTimeout('/api/tutor', buildBody(), {
      timeoutMs: REQUEST_TIMEOUT_MS,
      signal,
      timeoutMessage:
        'The AI tutor took too long to respond (timed out after 25s). Please retry.',
      defaultErrorMessage: 'AI tutor request failed',
    });
  } catch (error) {
    if (
      error?.code === 'INDEX_NOT_FOUND' &&
      includeDocument &&
      studyDocument?.chunks?.length > 0
    ) {
      const reindexed = await indexDocumentInBatches({
        document: studyDocument,
        signal,
      });
      if (typeof onIndexRecovered === 'function') {
        onIndexRecovered(reindexed);
      }
      return postJsonWithTimeout('/api/tutor', buildBody(), {
        timeoutMs: REQUEST_TIMEOUT_MS,
        signal,
        timeoutMessage:
          'The AI tutor took too long to respond (timed out after 25s). Please retry.',
        defaultErrorMessage: 'AI tutor request failed',
      });
    }
    throw error;
  }
}

function normalizeQuestionForDedupe(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuplicateQuestion(candidateText, existingNormalized) {
  const norm = normalizeQuestionForDedupe(candidateText);
  if (!norm) return true;
  if (existingNormalized.includes(norm)) return true;

  const tokensA = new Set(norm.split(' ').filter((w) => w.length >= 3));
  if (tokensA.size === 0) return false;

  for (const prev of existingNormalized) {
    const tokensB = new Set(prev.split(' ').filter((w) => w.length >= 3));
    if (tokensB.size === 0) continue;
    let intersection = 0;
    for (const token of tokensA) {
      if (tokensB.has(token)) intersection += 1;
    }
    const union = tokensA.size + tokensB.size - intersection;
    if (union > 0 && intersection / union >= 0.72) {
      return true;
    }
  }
  return false;
}

const MAX_QUIZ_QUESTIONS = 100;
const QUIZ_BATCH_SIZE = 5;

function getMixedDifficultyDistribution(totalCount) {
  if (totalCount <= 1) {
    return { Beginner: 0, Intermediate: totalCount, Advanced: 0 };
  }
  if (totalCount === 2) {
    return { Beginner: 1, Intermediate: 1, Advanced: 0 };
  }
  const beginner = Math.round(totalCount * 0.25);
  const advanced = Math.round(totalCount * 0.25);
  const intermediate = totalCount - beginner - advanced;
  return {
    Beginner: beginner,
    Intermediate: intermediate,
    Advanced: advanced,
  };
}

function buildQuizBatchPlan(level, questionCount) {
  const safeCount = Math.max(
    1,
    Math.min(MAX_QUIZ_QUESTIONS, Math.trunc(Number(questionCount) || 5))
  );

  const rawSteps = [];

  if (level === 'Mixed') {
    const dist = getMixedDifficultyDistribution(safeCount);
    for (const diff of ['Beginner', 'Intermediate', 'Advanced']) {
      let remaining = dist[diff] || 0;
      while (remaining > 0) {
        const batchCount = Math.min(QUIZ_BATCH_SIZE, remaining);
        rawSteps.push({ level: diff, count: batchCount });
        remaining -= batchCount;
      }
    }
  } else {
    let remaining = safeCount;
    while (remaining > 0) {
      const batchCount = Math.min(QUIZ_BATCH_SIZE, remaining);
      rawSteps.push({ level, count: batchCount });
      remaining -= batchCount;
    }
  }

  return rawSteps.map((step, idx) => ({
    ...step,
    sectionIndex: idx,
  }));
}

function isValidQuizQuestion(q, requestedType) {
  if (
    !q ||
    typeof q.question !== 'string' ||
    q.question.trim().length === 0 ||
    !Array.isArray(q.options) ||
    typeof q.explanation !== 'string' ||
    q.explanation.trim().length === 0 ||
    !Number.isInteger(q.sourcePage) ||
    q.sourcePage < 1
  ) {
    return false;
  }

  const itemType = q.questionType || 'Multiple Choice';
  if (requestedType === 'Multiple Choice' && itemType !== 'Multiple Choice') {
    return false;
  }
  if (requestedType === 'True/False' && itemType !== 'True/False') {
    return false;
  }

  if (itemType === 'True/False') {
    return (
      q.options.length === 2 &&
      ['True', 'False'].includes(q.correctAnswer) &&
      q.options.every((o) => o && typeof o.text === 'string' && o.text.trim().length > 0)
    );
  }

  return (
    q.options.length === 4 &&
    ['A', 'B', 'C', 'D'].includes(q.correctAnswer) &&
    q.options.every((o) => o && typeof o.text === 'string' && o.text.trim().length > 0)
  );
}

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Request cancelled.');
      err.code = 'REQUEST_CANCELLED';
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Request cancelled.');
      err.code = 'REQUEST_CANCELLED';
      reject(err);
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

/**
 * Generate a 1-100 question quiz (Multiple Choice, True/False, or Mixed)
 * in manageable batches of up to 5 questions from the indexed PDF via POST /api/quiz.
 */
export async function generateQuiz({
  language,
  level,
  questionType = 'Multiple Choice',
  questionCount = 5,
  studyDocument,
  previousQuestions = [],
  onProgress,
  onIndexRecovered,
  signal,
}) {
  if (!studyDocument?.documentId || !studyDocument?.hasSelectableText) {
    throw new Error(
      'Please upload a text-based PDF in Study Material before generating a quiz.'
    );
  }

  const parsedCount = Math.trunc(Number(questionCount));
  if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > MAX_QUIZ_QUESTIONS) {
    throw new Error('Question count must be a whole number between 1 and 100.');
  }

  const totalChars = Number(studyDocument.totalCharacters) || 0;
  const maxSupportedByContent = Math.max(5, Math.floor(totalChars / 45));
  if (parsedCount > maxSupportedByContent) {
    throw new Error(
      `The uploaded PDF ("${studyDocument.fileName}") contains ${totalChars.toLocaleString()} extracted characters, which is not enough distinct content for ${parsedCount} non-repetitive questions without inventing facts. Choose up to ${maxSupportedByContent} questions or upload a larger PDF.`
    );
  }

  const batchPlan = buildQuizBatchPlan(level, parsedCount);
  const targetTotal = batchPlan.reduce((sum, b) => sum + b.count, 0);
  const totalSections = batchPlan.length;

  const overallStart = performance.now();
  const acceptedQuestions = [];
  const seenNormalized = previousQuestions
    .map(normalizeQuestionForDedupe)
    .filter(Boolean);
  const allPreviousTexts = [...previousQuestions];
  const usedChunkIds = [];

  let latestMeta = null;

  const runSingleBatch = async ({
    batchLevel,
    batchType = questionType,
    batchCount,
    sectionIndex,
    sectionsCount,
  }) => {
    const body = {
      language,
      level: batchLevel,
      questionType: batchType,
      count: batchCount,
      sectionIndex,
      totalSections: sectionsCount,
      excludeChunkIds: usedChunkIds.slice(-250),
      documentId: studyDocument.documentId,
      previousQuestions: allPreviousTexts.slice(-50),
    };

    const callOnce = async () => {
      try {
        return await postJsonWithTimeout('/api/quiz', body, {
          timeoutMs: QUIZ_TIMEOUT_MS,
          signal,
          timeoutMessage:
            'Quiz generation took too long (timed out after 30s). Please retry.',
          defaultErrorMessage: 'Quiz generation failed',
        });
      } catch (error) {
        if (error?.code === 'INDEX_NOT_FOUND' && studyDocument?.chunks?.length > 0) {
          const reindexed = await indexDocumentInBatches({
            document: studyDocument,
            signal,
          });
          if (typeof onIndexRecovered === 'function') {
            onIndexRecovered(reindexed);
          }
          return postJsonWithTimeout('/api/quiz', body, {
            timeoutMs: QUIZ_TIMEOUT_MS,
            signal,
            timeoutMessage:
              'Quiz generation took too long (timed out after 30s). Please retry.',
            defaultErrorMessage: 'Quiz generation failed',
          });
        }
        throw error;
      }
    };

    try {
      return await callOnce();
    } catch (error) {
      const retryableCodes = new Set([
        'GEMINI_RATE_LIMIT',
        'GEMINI_UNAVAILABLE',
        'GEMINI_TIMEOUT',
        'QUIZ_INCOMPLETE_OUTPUT',
        'QUIZ_INVALID_JSON',
      ]);
      if (retryableCodes.has(error?.code)) {
        await sleepWithAbort(1200, signal);
        return callOnce();
      }
      throw error;
    }
  };

  const acceptFromResult = (result, expectedLevel, maxToAccept) => {
    latestMeta = result;
    if (Array.isArray(result.retrievedChunks)) {
      for (const chunk of result.retrievedChunks) {
        if (chunk?.chunkId && !usedChunkIds.includes(chunk.chunkId)) {
          usedChunkIds.push(chunk.chunkId);
        }
      }
    }

    let added = 0;
    for (const q of result.questions || []) {
      if (added >= maxToAccept) break;
      if (!isValidQuizQuestion(q, questionType)) continue;
      if (isDuplicateQuestion(q.question, seenNormalized)) continue;

      seenNormalized.push(normalizeQuestionForDedupe(q.question));
      allPreviousTexts.push(q.question);
      acceptedQuestions.push({
        ...q,
        questionType: q.questionType || (questionType === 'True/False' ? 'True/False' : 'Multiple Choice'),
        difficulty: q.difficulty || expectedLevel,
      });
      added += 1;
    }
  };

  if (typeof onProgress === 'function') {
    onProgress({
      generatedCount: 0,
      targetCount: targetTotal,
      batchIndex: 0,
      totalBatches: totalSections,
      currentLevel: batchPlan[0].level,
    });
  }

  for (let i = 0; i < batchPlan.length; i += 1) {
    const step = batchPlan[i];
    let batchType = questionType;
    if (questionType === 'Mixed' && step.count === 1) {
      batchType = i % 2 === 1 ? 'True/False' : 'Multiple Choice';
    }
    const result = await runSingleBatch({
      batchLevel: step.level,
      batchType,
      batchCount: step.count,
      sectionIndex: step.sectionIndex,
      sectionsCount: totalSections,
    });

    acceptFromResult(result, step.level, step.count);

    if (typeof onProgress === 'function') {
      onProgress({
        generatedCount: acceptedQuestions.length,
        targetCount: targetTotal,
        batchIndex: i + 1,
        totalBatches: totalSections,
        currentLevel: step.level,
      });
    }
  }

  // Top-up missing questions if deduplication filtered any out.
  const targetByDifficulty =
    level === 'Mixed'
      ? getMixedDifficultyDistribution(targetTotal)
      : { [level]: targetTotal };

  let topUpAttempts = 0;
  const maxTopUps = Math.min(12, Math.max(5, Math.ceil(targetTotal / 5)));
  while (acceptedQuestions.length < targetTotal && topUpAttempts < maxTopUps) {
    topUpAttempts += 1;
    const currentCounts = { Beginner: 0, Intermediate: 0, Advanced: 0 };
    for (const q of acceptedQuestions) {
      currentCounts[q.difficulty] = (currentCounts[q.difficulty] || 0) + 1;
    }

    const missingEntry = Object.entries(targetByDifficulty).find(
      ([diff, needed]) => (currentCounts[diff] || 0) < needed
    );
    if (!missingEntry) break;

    const [missingLevel, neededCount] = missingEntry;
    const deficit = neededCount - (currentCounts[missingLevel] || 0);
    const result = await runSingleBatch({
      batchLevel: missingLevel,
      batchCount: Math.min(QUIZ_BATCH_SIZE, deficit),
      sectionIndex: (topUpAttempts * 3 + 1) % Math.max(1, totalSections),
      sectionsCount: totalSections,
    });

    acceptFromResult(result, missingLevel, deficit);

    if (typeof onProgress === 'function') {
      onProgress({
        generatedCount: acceptedQuestions.length,
        targetCount: targetTotal,
        batchIndex: totalSections,
        totalBatches: totalSections,
        currentLevel: missingLevel,
      });
    }
  }

  if (acceptedQuestions.length !== targetTotal) {
    throw new Error(
      `Generated ${acceptedQuestions.length} of ${targetTotal} unique validated questions from "${studyDocument.fileName}". The PDF may not have enough distinct material for ${targetTotal} non-repetitive questions — try a smaller question count or retry.`
    );
  }

  const finalQuestions = acceptedQuestions.map((q, idx) => ({
    ...q,
    id: `quiz-q-${idx + 1}`,
  }));

  const difficultyCounts = { Beginner: 0, Intermediate: 0, Advanced: 0 };
  const typeCounts = { 'Multiple Choice': 0, 'True/False': 0 };
  for (const q of finalQuestions) {
    difficultyCounts[q.difficulty] = (difficultyCounts[q.difficulty] || 0) + 1;
    typeCounts[q.questionType] = (typeCounts[q.questionType] || 0) + 1;
  }

  return {
    questions: finalQuestions,
    totalQuestions: finalQuestions.length,
    difficultyCounts,
    typeCounts,
    questionType,
    language,
    level,
    model: latestMeta?.model || '',
    documentName: latestMeta?.documentName || studyDocument.fileName,
    retrievalMode: latestMeta?.retrievalMode || 'hybrid-bm25-semantic',
    clientDurationMs: Math.round(performance.now() - overallStart),
    timestamp: new Date().toISOString(),
  };
}
