import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { env } from '../config/env.js';
import {
  DocumentIndexError,
  retrieveRelevantChunks,
  selectQuizChunks,
} from './documentIndexService.js';

const MAX_RETRIEVED_CHARS = 6000;
const MAX_PASSAGES = 5;
const MAX_PASSAGE_CHARS = 1600;
const MAX_QUIZ_CONTEXT_CHARS = 10000;
const MAX_QUIZ_PAGES = 8;
const QUIZ_QUESTION_COUNT = 5;
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

const OUTPUT_TOKEN_LIMITS = {
  Beginner: 550,
  Intermediate: 650,
  Advanced: 700,
};

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to',
  'for', 'of', 'with', 'by', 'from', 'as', 'into', 'about', 'what',
  'which', 'who', 'whom', 'whose', 'when', 'where', 'why', 'how',
  'do', 'does', 'did', 'can', 'could', 'would', 'should', 'will',
  'my', 'your', 'our', 'their', 'this', 'that', 'these', 'those',
  'me', 'you', 'it', 'its', 'explain', 'tell', 'give', 'example',
  'say', 'mean', 'define', 'describe', 'notes', 'pdf', 'document',
]);

let cachedClient = null;
let cachedApiKey = '';

function getGeminiClient() {
  if (!cachedClient || cachedApiKey !== env.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
    cachedApiKey = env.geminiApiKey;
  }
  return cachedClient;
}

export class TutorServiceError extends Error {
  constructor(message, statusCode = 500, code = 'TUTOR_ERROR') {
    super(message);
    this.name = 'TutorServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function sanitizeErrorMessage(message) {
  let cleaned =
    typeof message === 'string' ? message : 'Unexpected AI service error.';
  if (env.geminiApiKey) {
    cleaned = cleaned.replaceAll(env.geminiApiKey, '[REDACTED]');
  }
  return cleaned;
}

function buildThinkingConfig(modelName) {
  const lower = (modelName || '').toLowerCase();
  if (lower.startsWith('gemini-3')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (lower.startsWith('gemini-2.5')) {
    return { thinkingBudget: 0 };
  }
  return undefined;
}

function tokenizeQuery(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function extractExplicitPageNumbers(question, validPageSet) {
  const requested = new Set();
  const pageRegex = /\b(?:page|pages|pg|p\.)\s*(\d{1,4})(?:\s*[-–to]+\s*(\d{1,4}))?/gi;
  let match;

  while ((match = pageRegex.exec(question)) !== null) {
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (Number.isInteger(start) && Number.isInteger(end) && end >= start) {
      for (let p = start; p <= Math.min(end, start + 5); p += 1) {
        if (validPageSet.has(p)) {
          requested.add(p);
        }
      }
    }
  }
  return requested;
}

function isBroadDocumentQuery(question) {
  const lower = question.toLowerCase();
  return /\b(pdf|document|notes|chapter|uploaded|summary|summarize|overview|key concepts|revision)\b/.test(
    lower
  ) || /(నోట్స్|పిడిఎఫ్|సారాంశం|పాఠం|పుస్తకం|పేజీ)/.test(question);
}

function pickBestSnippet(pageText, keywords) {
  const trimmed = pageText.trim();
  if (trimmed.length <= MAX_PASSAGE_CHARS) {
    return trimmed;
  }

  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1) {
    return `${trimmed.slice(0, MAX_PASSAGE_CHARS).trimEnd()}...`;
  }

  const scoredParagraphs = paragraphs.map((para, index) => {
    const lower = para.toLowerCase();
    let hits = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) hits += 1;
    }
    return { para, index, hits };
  });

  scoredParagraphs.sort((a, b) => b.hits - a.hits || a.index - b.index);

  const selected = [];
  let charCount = 0;
  for (const item of scoredParagraphs) {
    if (charCount + item.para.length > MAX_PASSAGE_CHARS && selected.length > 0) {
      break;
    }
    selected.push(item);
    charCount += item.para.length;
    if (charCount >= MAX_PASSAGE_CHARS) break;
  }

  selected.sort((a, b) => a.index - b.index);
  return selected.map((item) => item.para).join('\n\n');
}

/**
 * Retrieve only relevant passages with exact page numbers instead of dumping an entire PDF.
 */
function retrieveRelevantDocumentContext(question, document) {
  if (!document || !Array.isArray(document.pages)) {
    return { text: '', validPageNumbers: [], truncated: false };
  }

  const nonEmptyPages = document.pages.filter(
    (page) =>
      Number.isInteger(page.pageNumber) &&
      page.pageNumber >= 1 &&
      typeof page.text === 'string' &&
      page.text.trim().length > 0
  );

  if (nonEmptyPages.length === 0) {
    return { text: '', validPageNumbers: [], truncated: false };
  }

  const validPageSet = new Set(nonEmptyPages.map((p) => p.pageNumber));
  const explicitPages = extractExplicitPageNumbers(question, validPageSet);
  const keywords = tokenizeQuery(question);
  const broadQuery = isBroadDocumentQuery(question);

  const scored = nonEmptyPages.map((page) => {
    const lower = page.text.toLowerCase();
    let score = explicitPages.has(page.pageNumber) ? 100 : 0;

    for (const kw of keywords) {
      if (lower.includes(kw)) {
        score += 10;
      } else if (kw.length >= 4 && lower.includes(kw.slice(0, 4))) {
        score += 3;
      }
    }

    return { page, score };
  });

  let candidates = scored.filter((item) => item.score > 0);

  if (candidates.length === 0) {
    if (broadQuery) {
      // Broad summary/notes request: send the opening pages up to limits.
      candidates = scored.slice(0, MAX_PASSAGES);
    } else {
      // General question unrelated to the uploaded PDF: do not send unrelated document text.
      return { text: '', validPageNumbers: [], truncated: false };
    }
  } else {
    candidates.sort(
      (a, b) => b.score - a.score || a.page.pageNumber - b.page.pageNumber
    );
    candidates = candidates.slice(0, MAX_PASSAGES);
    candidates.sort((a, b) => a.page.pageNumber - b.page.pageNumber);
  }

  const chunks = [];
  const validPageNumbers = [];
  let totalChars = 0;
  let truncated = nonEmptyPages.length > candidates.length;

  for (const { page } of candidates) {
    const snippet = pickBestSnippet(page.text, keywords);
    const chunk = `[Page ${page.pageNumber}]\n${snippet}`;
    if (totalChars + chunk.length > MAX_RETRIEVED_CHARS && chunks.length > 0) {
      truncated = true;
      break;
    }
    chunks.push(chunk);
    validPageNumbers.push(page.pageNumber);
    totalChars += chunk.length;
  }

  return {
    text: chunks.join('\n\n'),
    validPageNumbers,
    truncated,
  };
}

function buildSystemInstruction({
  language,
  level,
  hasDocument,
  validPageNumbers,
  missingFromIndexedDocument = false,
  indexedDocumentName = '',
}) {
  const languageGuidance =
    language === 'Telugu'
      ? 'Respond in clear, natural Telugu script (తెలుగు). Put key technical terms in English inside parentheses on first mention.'
      : 'Respond in clear, concise English.';

  const levelGuidance = {
    Beginner:
      'Beginner level: give a concise, easy-to-follow explanation with simple words and ONE simple concrete example. Keep it brief.',
    Intermediate:
      'Intermediate level: give a clear explanation with key points/formulas and one practical example.',
    Advanced:
      'Advanced level: give a technically detailed, focused explanation covering core principles and one substantive technical example. Avoid filler.',
  }[level];

  let groundingGuidance;
  if (hasDocument) {
    groundingGuidance = `Retrieved study excerpts (exact page numbers: [${validPageNumbers.join(', ')}]). Answer using these retrieved passages first. Only cite [Page X] for page numbers in that list that directly support the point; NEVER invent citations or page references. Label "From Your Study Material" vs "General Knowledge & Examples".`;
  } else if (missingFromIndexedDocument) {
    groundingGuidance = `The uploaded PDF ("${indexedDocumentName}") was searched and does NOT contain passages answering this question. Explicitly tell the student that the uploaded document does not contain the answer, NEVER invent page references or claim the PDF says something it does not, and then briefly provide accurate general educational help.`;
  } else {
    groundingGuidance =
      'No document passages apply to this question. Answer concisely using general educational knowledge and do not invent page numbers.';
  }

  return [
    'You are VIDYA BRIDGE, an adaptive multilingual AI tutor.',
    languageGuidance,
    levelGuidance,
    groundingGuidance,
  ].join('\n');
}

function mapGeminiSdkError(error) {
  if (error?.name === 'AbortError' || error?.name === 'APIConnectionTimeoutError') {
    return new TutorServiceError(
      'The AI model took too long to respond. Please retry or shorten your question.',
      504,
      'GEMINI_TIMEOUT'
    );
  }

  const status = Number(error?.status || error?.statusCode || 0);
  const rawMessage = sanitizeErrorMessage(error?.message || '');
  const lower = rawMessage.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key') ||
    lower.includes('permission denied') ||
    lower.includes('unauthenticated')
  ) {
    return new TutorServiceError(
      'Gemini API authentication failed. Please check GEMINI_API_KEY in server/.env.',
      502,
      'GEMINI_AUTH_ERROR'
    );
  }

  if (status === 429 || lower.includes('quota') || lower.includes('rate limit')) {
    return new TutorServiceError(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      429,
      'GEMINI_RATE_LIMIT'
    );
  }

  if (status === 503 || lower.includes('high demand') || lower.includes('unavailable')) {
    return new TutorServiceError(
      'The Gemini AI service is temporarily busy. Please retry in a few seconds.',
      503,
      'GEMINI_UNAVAILABLE'
    );
  }

  if (status === 404 || lower.includes('not found')) {
    return new TutorServiceError(
      `Configured Gemini model "${env.geminiModel}" was not found. Check GEMINI_MODEL in server/.env.`,
      502,
      'GEMINI_MODEL_NOT_FOUND'
    );
  }

  if (status >= 400 && status < 500) {
    return new TutorServiceError(
      `Gemini API rejected the request: ${rawMessage}`,
      502,
      'GEMINI_BAD_REQUEST'
    );
  }

  return new TutorServiceError(
    'Unable to reach Gemini AI service right now. Please try again shortly.',
    502,
    'GEMINI_UPSTREAM_ERROR'
  );
}

export async function generateTutorResponse({
  question,
  language,
  level,
  documentId,
  document,
}) {
  const backendStart = performance.now();

  if (!env.geminiApiKey) {
    throw new TutorServiceError(
      'Server configuration error: GEMINI_API_KEY is missing in server/.env.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }

  let docContext = { text: '', validPageNumbers: [] };
  let documentName = null;
  let retrievalMeta = null;
  let missingFromIndexedDocument = false;

  if (documentId) {
    let retrieval;
    try {
      retrieval = await retrieveRelevantChunks({
        documentId,
        query: question,
        topK: 4,
      });
    } catch (error) {
      if (error instanceof DocumentIndexError) {
        throw new TutorServiceError(error.message, error.statusCode, error.code);
      }
      throw error;
    }

    documentName = retrieval.documentName;
    if (retrieval.hasRelevantMatch && retrieval.chunks.length > 0) {
      const pageSet = new Set();
      const passageBlocks = retrieval.chunks.map((chunk) => {
        for (const p of chunk.pageNumbers || []) pageSet.add(p);
        return `--- Excerpt (${chunk.pageLabel}) ---\n${chunk.text}`;
      });
      docContext = {
        text: passageBlocks.join('\n\n'),
        validPageNumbers: Array.from(pageSet).sort((a, b) => a - b),
      };
      retrievalMeta = {
        mode: retrieval.retrievalMode,
        matched: true,
        retrievalMs: retrieval.retrievalMs,
        chunks: retrieval.chunks.map((c) => ({
          chunkId: c.chunkId,
          pageLabel: c.pageLabel,
          score: c.score,
        })),
      };
    } else {
      missingFromIndexedDocument = true;
      retrievalMeta = {
        mode: retrieval.retrievalMode,
        matched: false,
        retrievalMs: retrieval.retrievalMs,
        chunks: [],
      };
    }
  } else if (document) {
    docContext = retrieveRelevantDocumentContext(question, document);
    documentName = document.fileName || 'Uploaded PDF';
  }

  const hasDocument = docContext.validPageNumbers.length > 0;

  const systemInstruction = buildSystemInstruction({
    language,
    level,
    hasDocument,
    validPageNumbers: docContext.validPageNumbers,
    missingFromIndexedDocument,
    indexedDocumentName: documentName || '',
  });

  const userPrompt = hasDocument
    ? [
        `Study Material (${documentName || 'Uploaded PDF'}):`,
        docContext.text,
        `Question (${language}, ${level}): ${question}`,
      ].join('\n\n')
    : `Question (${language}, ${level}): ${question}`;

  const ai = getGeminiClient();
  const thinkingConfig = buildThinkingConfig(env.geminiModel);
  const maxOutputTokens = OUTPUT_TOKEN_LIMITS[level] || 650;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), env.geminiTimeoutMs);
  const geminiStart = performance.now();

  try {
    const config = {
      systemInstruction,
      temperature: 0.35,
      maxOutputTokens,
      abortSignal: controller.signal,
    };

    if (thinkingConfig) {
      config.thinkingConfig = thinkingConfig;
    }

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: userPrompt,
      config,
    });

    const geminiMs = Math.round(performance.now() - geminiStart);
    const answer = typeof response?.text === 'string' ? response.text.trim() : '';

    if (!answer) {
      throw new TutorServiceError(
        'Gemini returned an empty response. Please rephrase your question and try again.',
        502,
        'GEMINI_EMPTY_RESPONSE'
      );
    }

    const backendMs = Math.round(performance.now() - backendStart);

    return {
      answer,
      language,
      level,
      model: env.geminiModel,
      documentUsed: hasDocument,
      documentName: hasDocument || missingFromIndexedDocument ? documentName : null,
      availablePages: docContext.validPageNumbers,
      sourceMode: hasDocument
        ? 'document-and-general'
        : missingFromIndexedDocument
          ? 'not-found-in-document'
          : 'general-knowledge',
      retrieval: retrievalMeta,
      timings: {
        backendMs,
        geminiMs,
      },
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof TutorServiceError) {
      throw error;
    }
    throw mapGeminiSdkError(error);
  } finally {
    clearTimeout(timeoutId);
  }
}

const QUIZ_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionType: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          sourcePage: { type: Type.INTEGER, nullable: true },
        },
        required: [
          'questionType',
          'question',
          'options',
          'correctIndex',
          'explanation',
          'sourcePage',
        ],
      },
    },
  },
  required: ['questions'],
};

function buildQuizDocumentContext(document) {
  if (!document || !Array.isArray(document.pages)) {
    throw new TutorServiceError(
      'Uploaded PDF content is required to generate a practice quiz.',
      400,
      'QUIZ_DOCUMENT_REQUIRED'
    );
  }

  const nonEmptyPages = document.pages.filter(
    (page) =>
      Number.isInteger(page.pageNumber) &&
      page.pageNumber >= 1 &&
      typeof page.text === 'string' &&
      page.text.trim().length > 0
  );

  if (nonEmptyPages.length === 0) {
    throw new TutorServiceError(
      'The uploaded PDF does not contain selectable text to generate a quiz.',
      400,
      'QUIZ_EMPTY_DOCUMENT'
    );
  }

  let selectedPages = nonEmptyPages;
  if (nonEmptyPages.length > MAX_QUIZ_PAGES) {
    // Evenly sample pages across the document so questions cover multiple sections.
    selectedPages = [];
    const step = (nonEmptyPages.length - 1) / (MAX_QUIZ_PAGES - 1);
    const seen = new Set();
    for (let i = 0; i < MAX_QUIZ_PAGES; i += 1) {
      const idx = Math.round(i * step);
      if (!seen.has(idx)) {
        seen.add(idx);
        selectedPages.push(nonEmptyPages[idx]);
      }
    }
  }

  const chunks = [];
  const validPageNumbers = [];
  let totalChars = 0;

  for (const page of selectedPages) {
    const trimmed = page.text.trim();
    const snippet =
      trimmed.length > 2200 ? `${trimmed.slice(0, 2200).trimEnd()}...` : trimmed;
    const chunk = `[Page ${page.pageNumber}]\n${snippet}`;

    if (totalChars + chunk.length > MAX_QUIZ_CONTEXT_CHARS && chunks.length > 0) {
      break;
    }

    chunks.push(chunk);
    validPageNumbers.push(page.pageNumber);
    totalChars += chunk.length;
  }

  return {
    text: chunks.join('\n\n'),
    validPageNumbers,
  };
}

function cleanOptionText(raw) {
  return String(raw || '')
    .replace(/^[A-Da-d][).:\-]\s+/, '')
    .trim();
}

function normalizeForDedupe(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuplicateQuestion(candidateText, existingNormalized) {
  const norm = normalizeForDedupe(candidateText);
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

function buildTrueFalseOptions(language) {
  if (language === 'Telugu') {
    return [
      { key: 'True', text: 'సత్యం (True)' },
      { key: 'False', text: 'అసత్యం (False)' },
    ];
  }
  return [
    { key: 'True', text: 'True' },
    { key: 'False', text: 'False' },
  ];
}

function normalizeQuizQuestions(
  parsed,
  validPageSet,
  {
    targetCount = QUIZ_QUESTION_COUNT,
    level = 'Beginner',
    questionType = 'Multiple Choice',
    language = 'English',
    previousQuestions = [],
  } = {}
) {
  const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const normalized = [];
  const seenNormalized = previousQuestions
    .map(normalizeForDedupe)
    .filter(Boolean);

  for (let i = 0; i < rawList.length && normalized.length < targetCount; i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;

    const questionText =
      typeof item.question === 'string' ? item.question.trim() : '';
    if (!questionText || isDuplicateQuestion(questionText, seenNormalized)) {
      continue;
    }

    const explanation =
      typeof item.explanation === 'string' ? item.explanation.trim() : '';
    if (!explanation) continue;

    const rawPage = item.sourcePage;
    if (!Number.isInteger(rawPage) || !validPageSet.has(rawPage)) {
      continue;
    }

    const rawItemType = String(item.questionType || '').toLowerCase();
    const rawOptions = Array.isArray(item.options) ? item.options : [];
    const cleanedOptions = rawOptions.map(cleanOptionText).filter(Boolean);
    const correctIndex = Number(item.correctIndex);

    const isTrueFalseItem =
      questionType === 'True/False' ||
      (questionType === 'Mixed' &&
        (rawItemType.includes('true') ||
          rawItemType.includes('false') ||
          cleanedOptions.length === 2));

    if (isTrueFalseItem) {
      if (questionType === 'Multiple Choice') continue;
      if (!Number.isInteger(correctIndex) || (correctIndex !== 0 && correctIndex !== 1)) {
        continue;
      }

      let isTrueCorrect = correctIndex === 0;
      if (cleanedOptions.length >= 2) {
        const chosenText = String(cleanedOptions[correctIndex] || '').toLowerCase();
        if (chosenText.includes('false') || chosenText.includes('అసత్యం')) {
          isTrueCorrect = false;
        } else if (chosenText.includes('true') || chosenText.includes('సత్యం')) {
          isTrueCorrect = true;
        }
      }

      seenNormalized.push(normalizeForDedupe(questionText));
      normalized.push({
        id: `quiz-q-${Date.now()}-${normalized.length + 1}`,
        questionType: 'True/False',
        difficulty: level,
        question: questionText,
        options: buildTrueFalseOptions(language),
        correctAnswer: isTrueCorrect ? 'True' : 'False',
        explanation,
        sourcePage: rawPage,
      });
      continue;
    }

    // Multiple Choice branch (4 distinct options)
    if (questionType === 'True/False') continue;
    const mcOptions = cleanedOptions.slice(0, 4);
    if (
      mcOptions.length !== 4 ||
      new Set(mcOptions.map((opt) => opt.toLowerCase())).size !== 4
    ) {
      continue;
    }

    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      continue;
    }

    seenNormalized.push(normalizeForDedupe(questionText));
    normalized.push({
      id: `quiz-q-${Date.now()}-${normalized.length + 1}`,
      questionType: 'Multiple Choice',
      difficulty: level,
      question: questionText,
      options: mcOptions.map((text, idx) => ({
        key: OPTION_KEYS[idx],
        text,
      })),
      correctAnswer: OPTION_KEYS[correctIndex],
      explanation,
      sourcePage: rawPage,
    });
  }

  if (normalized.length === 0) {
    throw new TutorServiceError(
      `Generated 0 of ${targetCount} unique valid quiz questions from this section. The PDF may not contain enough distinct material for this request, or you can retry.`,
      502,
      'QUIZ_INCOMPLETE_OUTPUT'
    );
  }

  return normalized;
}

export async function generateQuizFromDocument({
  language,
  level,
  questionType = 'Multiple Choice',
  count = QUIZ_QUESTION_COUNT,
  sectionIndex = 0,
  totalSections = 1,
  excludeChunkIds = [],
  documentId,
  document,
  previousQuestions = [],
}) {
  const backendStart = performance.now();

  if (!env.geminiApiKey) {
    throw new TutorServiceError(
      'Server configuration error: GEMINI_API_KEY is missing in server/.env.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }

  const targetCount = Math.max(1, Math.min(10, Number(count) || QUIZ_QUESTION_COUNT));
  const askCount = Math.min(8, targetCount + 1);

  let docContext;
  let documentName;
  let retrievalMode = 'inline-document';
  let retrievedChunksMeta = [];

  if (documentId) {
    let selected;
    try {
      selected = await selectQuizChunks({
        documentId,
        count: 4,
        sectionIndex,
        totalSections,
        level,
        excludeChunkIds,
        previousQuestions,
      });
    } catch (error) {
      if (error instanceof DocumentIndexError) {
        throw new TutorServiceError(error.message, error.statusCode, error.code);
      }
      throw error;
    }

    documentName = selected.documentName;
    retrievalMode = selected.retrievalMode;
    const pageSet = new Set();
    const blocks = selected.chunks.map((chunk) => {
      for (const p of chunk.pageNumbers || []) pageSet.add(p);
      return `--- Passage (${chunk.pageLabel}) ---\n${chunk.text}`;
    });
    retrievedChunksMeta = selected.chunks.map((c) => ({
      chunkId: c.chunkId,
      pageLabel: c.pageLabel,
    }));
    docContext = {
      text: blocks.join('\n\n'),
      validPageNumbers: Array.from(pageSet).sort((a, b) => a - b),
    };
  } else {
    docContext = buildQuizDocumentContext(document);
    documentName = document.fileName || 'Uploaded PDF';
  }

  const validPageSet = new Set(docContext.validPageNumbers);

  const languageGuidance =
    language === 'Telugu'
      ? 'Write every question/statement, all options, and every explanation in clear, natural Telugu script (తెలుగు), keeping essential technical terms in English in parentheses where helpful.'
      : 'Write every question/statement, all options, and every explanation in clear, accurate English.';

  const levelGuidance = {
    Beginner:
      'Beginner level: test core definitions and basic understanding directly from the study material.',
    Intermediate:
      'Intermediate level: test conceptual relationships, mechanisms, and applied understanding from the study material.',
    Advanced:
      'Advanced level: test deeper analysis, distinctions, and technical implications grounded strictly in the study material.',
  }[level];

  let typeGuidance;
  if (questionType === 'True/False') {
    typeGuidance =
      'Question type: True/False ONLY. Set questionType="True/False", write a clear factual statement (mix of true and false statements grounded in the text), set options=["True","False"], and set correctIndex=0 if True or 1 if False.';
  } else if (questionType === 'Mixed') {
    const tfGoal = Math.max(1, Math.floor(askCount * 0.4));
    const mcGoal = askCount - tfGoal;
    typeGuidance = `Question type: Mixed (${mcGoal} Multiple Choice and ${tfGoal} True/False). For Multiple Choice items set questionType="Multiple Choice" with 4 distinct options (correctIndex 0..3). For True/False items set questionType="True/False" with options=["True","False"] (correctIndex 0 for True, 1 for False).`;
  } else {
    typeGuidance =
      'Question type: Multiple Choice ONLY. Set questionType="Multiple Choice", provide 4 distinct options (correctIndex 0..3), and ensure exactly ONE option is unambiguously correct.';
  }

  const systemInstruction = [
    'You are VIDYA BRIDGE, generating a practice quiz strictly from the student’s uploaded PDF study material.',
    `Generate ${askCount} distinct questions strictly supported by the supplied PDF text. Do NOT invent facts or include unrelated topics.`,
    typeGuidance,
    `Valid source page numbers in these passages are [${docContext.validPageNumbers.join(', ')}]. Set sourcePage to the EXACT integer page number from that list where the answer is found. NEVER invent a page number or return null.`,
    'Keep each explanation concise (1-2 sentences) and helpful for a student reviewing their answer.',
    languageGuidance,
    levelGuidance,
  ].join('\n');

  const avoidPreviousBlock =
    Array.isArray(previousQuestions) && previousQuestions.length > 0
      ? `\nDo NOT repeat or paraphrase any of these previously asked questions:\n- ${previousQuestions
          .slice(-35)
          .join('\n- ')}`
      : '';

  const userPrompt = [
    `Uploaded PDF: ${documentName}`,
    '--- STUDY MATERIAL START ---',
    docContext.text,
    '--- STUDY MATERIAL END ---',
    `Create ${askCount} distinct ${questionType} questions in ${language} at ${level} difficulty strictly from the text above.${avoidPreviousBlock}`,
  ].join('\n\n');

  const ai = getGeminiClient();
  const thinkingConfig = buildThinkingConfig(env.geminiModel);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), env.geminiTimeoutMs);
  const geminiStart = performance.now();

  try {
    const config = {
      systemInstruction,
      temperature: 0.45,
      maxOutputTokens: 2800,
      responseMimeType: 'application/json',
      responseSchema: QUIZ_RESPONSE_SCHEMA,
      abortSignal: controller.signal,
    };

    if (thinkingConfig) {
      config.thinkingConfig = thinkingConfig;
    }

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: userPrompt,
      config,
    });

    const geminiMs = Math.round(performance.now() - geminiStart);
    const rawText = typeof response?.text === 'string' ? response.text.trim() : '';

    if (!rawText) {
      throw new TutorServiceError(
        'Gemini returned an empty quiz response. Please try again.',
        502,
        'GEMINI_EMPTY_RESPONSE'
      );
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new TutorServiceError(
        'Gemini returned malformed quiz data. Please try generating the quiz again.',
        502,
        'QUIZ_INVALID_JSON'
      );
    }

    const questions = normalizeQuizQuestions(parsed, validPageSet, {
      targetCount,
      level,
      questionType,
      language,
      previousQuestions,
    });
    const backendMs = Math.round(performance.now() - backendStart);

    return {
      questions,
      totalQuestions: questions.length,
      language,
      level,
      questionType,
      model: env.geminiModel,
      documentName,
      availablePages: docContext.validPageNumbers,
      retrievalMode,
      retrievedChunks: retrievedChunksMeta,
      timings: {
        backendMs,
        geminiMs,
      },
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof TutorServiceError) {
      throw error;
    }
    throw mapGeminiSdkError(error);
  } finally {
    clearTimeout(timeoutId);
  }
}
