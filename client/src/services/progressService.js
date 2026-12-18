const PROGRESS_STORAGE_KEY = 'vidya_bridge_learning_progress_v1';
const MAX_HISTORY_ITEMS = 50;

const TOPIC_STOP_WORDS = new Set([
  'according', 'after', 'all', 'also', 'among', 'an', 'and', 'another', 'any',
  'are', 'around', 'as', 'at', 'based', 'be', 'because', 'before', 'between',
  'both', 'but', 'by', 'called', 'can', 'circuit', 'circuits', 'concept',
  'correct', 'could', 'described', 'different', 'do', 'does', 'during', 'each',
  'either', 'equation', 'equations', 'explain', 'false', 'following', 'for',
  'formula', 'from', 'given', 'has', 'have', 'how', 'if', 'in', 'into', 'is',
  'it', 'its', 'known', 'law', 'material', 'meaning', 'more', 'most', 'must',
  'not', 'notes', 'of', 'on', 'one', 'only', 'or', 'other', 'page', 'pages',
  'pdf', 'primary', 'provided', 'question', 'regarding', 'related', 'relationship',
  'respect', 'said', 'same', 'section', 'select', 'should', 'shown', 'since',
  'statement', 'states', 'study', 'such', 'text', 'textbook', 'than', 'that',
  'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'to', 'true', 'two', 'under', 'unit', 'uploaded', 'used', 'using',
  'value', 'what', 'when', 'where', 'which', 'while', 'who', 'why', 'will',
  'with', 'within', 'without', 'would', 'your',
]);

function createEmptyProgress() {
  return {
    version: 1,
    quizzes: [],
  };
}

export function loadLearningProgress() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyProgress();
  }

  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.quizzes)) {
      return createEmptyProgress();
    }
    return {
      version: 1,
      quizzes: parsed.quizzes,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveLearningProgress(progress) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

export function clearLearningProgress() {
  const empty = createEmptyProgress();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return empty;
}

function toTitleCase(text) {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Extract a concise, real topic name for a quiz question using:
 * 1. Explicit "Topic:" / "Chapter:" / "Unit:" heading on its source PDF page (when loaded)
 * 2. Meaningful domain keywords from the question and explanation
 * 3. Source page fallback
 */
export function extractQuestionTopic(questionItem, studyDocument) {
  const pageNumber = questionItem?.sourcePage;

  if (
    Number.isInteger(pageNumber) &&
    studyDocument &&
    Array.isArray(studyDocument.pages)
  ) {
    const pageObj = studyDocument.pages.find((p) => p.pageNumber === pageNumber);
    const pageText = pageObj?.text || '';

    const topicLineMatch = pageText.match(/(?:^|\n)\s*Topic\s*:\s*([^\n.;]+)/i);
    if (topicLineMatch && topicLineMatch[1]) {
      return topicLineMatch[1].trim().slice(0, 60);
    }

    const headingMatch = pageText.match(
      /(?:^|\n)\s*(?:Chapter|Unit|Section)\s+\d+\s*:\s*([^\n.;]+)/i
    );
    if (headingMatch && headingMatch[1]) {
      return headingMatch[1].trim().slice(0, 60);
    }
  }

  // Extract capitalized multi-word technical terms (e.g., "Ohm's Law", "Kirchhoff's Voltage Law").
  const combined = `${questionItem?.question || ''} ${questionItem?.explanation || ''}`;
  const namedTermMatch = combined.match(
    /\b([A-Z][a-zA-Z'’]+(?:\s+(?:of|and|for|the)?\s*[A-Z][a-zA-Z'’]+){0,2}\s+(?:Law|Principle|Theorem|Rule|Effect|Equation|Circuit|Resistance|Capacitance|Inductance|Voltage|Current|Power|Energy|Biology|Photosynthesis|Mitochondria|Algebra))\b/
  );
  if (namedTermMatch && namedTermMatch[1]) {
    return namedTermMatch[1].trim().slice(0, 60);
  }

  // Extract top 2 non-stopword keywords (supports English and Unicode/Telugu words).
  const tokens = combined
    .split(/[^\p{L}\p{N}'’]+/u)
    .map((t) => t.trim())
    .filter(
      (t) =>
        t.length >= 3 &&
        !/^\d+$/.test(t) &&
        !TOPIC_STOP_WORDS.has(t.toLowerCase())
    );

  const uniqueKeywords = [];
  const seenLower = new Set();
  for (const token of tokens) {
    const low = token.toLowerCase();
    if (!seenLower.has(low)) {
      seenLower.add(low);
      uniqueKeywords.push(token);
      if (uniqueKeywords.length >= 2) break;
    }
  }

  if (uniqueKeywords.length > 0) {
    const joined = uniqueKeywords.join(' ');
    return /^[a-zA-Z\s'’]+$/.test(joined) ? toTitleCase(joined) : joined;
  }

  return Number.isInteger(pageNumber)
    ? `Page ${pageNumber} Concepts`
    : 'General Document Concepts';
}

/**
 * Record a completed quiz session into persistent progress storage.
 */
export function recordQuizAttempt(currentProgress, quizSession, studyDocument) {
  if (!quizSession || !Array.isArray(quizSession.questions) || quizSession.questions.length === 0) {
    return currentProgress;
  }

  const attemptId = quizSession.sessionId || `quiz-${Date.now()}`;
  if (currentProgress.quizzes.some((q) => q.id === attemptId)) {
    return currentProgress;
  }

  const topicMap = new Map();
  let correctCount = 0;
  let incorrectCount = 0;

  for (const q of quizSession.questions) {
    const chosen = quizSession.submittedAnswers?.[q.id];
    const isCorrect = chosen === q.correctAnswer;
    if (isCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }

    const topicName = extractQuestionTopic(q, studyDocument);
    const existing = topicMap.get(topicName) || {
      topic: topicName,
      total: 0,
      correct: 0,
      incorrect: 0,
      pages: [],
    };

    existing.total += 1;
    if (isCorrect) {
      existing.correct += 1;
    } else {
      existing.incorrect += 1;
    }

    if (Number.isInteger(q.sourcePage) && !existing.pages.includes(q.sourcePage)) {
      existing.pages.push(q.sourcePage);
      existing.pages.sort((a, b) => a - b);
    }

    topicMap.set(topicName, existing);
  }

  const totalQuestions = quizSession.questions.length;
  const percentage = Math.round((correctCount / totalQuestions) * 100);
  const topics = Array.from(topicMap.values());
  const weakTopics = topics
    .filter((t) => t.incorrect > 0 && t.correct / t.total < 0.75)
    .map((t) => t.topic);

  const entry = {
    id: attemptId,
    completedAt: new Date().toISOString(),
    documentName: quizSession.documentName || studyDocument?.fileName || 'Uploaded PDF',
    language: quizSession.language || 'English',
    level: quizSession.level || 'Beginner',
    questionType: quizSession.questionType || 'Multiple Choice',
    totalQuestions,
    correctCount,
    incorrectCount,
    percentage,
    topics,
    weakTopics,
  };

  const nextProgress = {
    version: 1,
    quizzes: [entry, ...currentProgress.quizzes].slice(0, MAX_HISTORY_ITEMS),
  };

  saveLearningProgress(nextProgress);
  return nextProgress;
}

/**
 * Derive aggregate stats, recent history, chart points, weak topics, and revision recommendations.
 */
export function computeProgressSummary(progress) {
  const quizzes = Array.isArray(progress?.quizzes) ? progress.quizzes : [];
  const quizzesAttempted = quizzes.length;

  if (quizzesAttempted === 0) {
    return {
      quizzesAttempted: 0,
      totalQuestionsAnswered: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      averageScorePercentage: 0,
      overallAccuracyPercentage: 0,
      recentQuizzes: [],
      chartPoints: [],
      topicStats: [],
      weakTopics: [],
      recommendedRevision: [],
    };
  }

  let totalQuestionsAnswered = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let sumPercentage = 0;

  const aggregatedTopics = new Map();

  for (const quiz of quizzes) {
    totalQuestionsAnswered += quiz.totalQuestions || 0;
    totalCorrect += quiz.correctCount || 0;
    totalIncorrect += quiz.incorrectCount || 0;
    sumPercentage += quiz.percentage || 0;

    for (const t of quiz.topics || []) {
      const prev = aggregatedTopics.get(t.topic) || {
        topic: t.topic,
        total: 0,
        correct: 0,
        incorrect: 0,
        pages: [],
        lastSeenAt: quiz.completedAt,
      };
      prev.total += t.total || 0;
      prev.correct += t.correct || 0;
      prev.incorrect += t.incorrect || 0;
      for (const p of t.pages || []) {
        if (!prev.pages.includes(p)) {
          prev.pages.push(p);
        }
      }
      prev.pages.sort((a, b) => a - b);
      if (quiz.completedAt > prev.lastSeenAt) {
        prev.lastSeenAt = quiz.completedAt;
      }
      aggregatedTopics.set(t.topic, prev);
    }
  }

  const averageScorePercentage = Math.round(sumPercentage / quizzesAttempted);
  const overallAccuracyPercentage =
    totalQuestionsAnswered > 0
      ? Math.round((totalCorrect / totalQuestionsAnswered) * 100)
      : 0;

  const topicStats = Array.from(aggregatedTopics.values())
    .map((item) => ({
      ...item,
      accuracy: item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0,
    }))
    .sort((a, b) => b.incorrect - a.incorrect || a.accuracy - b.accuracy);

  const weakTopics = topicStats.filter(
    (item) => item.incorrect > 0 && item.accuracy < 75
  );

  const recommendedRevision = weakTopics.slice(0, 5).map((item) => ({
    ...item,
    reason: `${item.incorrect} missed out of ${item.total} (${item.accuracy}% accuracy)`,
  }));

  // Chronological order (oldest -> newest) for the last 10 quizzes in the progress chart.
  const chartPoints = [...quizzes]
    .slice(0, 10)
    .reverse()
    .map((quiz, index) => ({
      id: quiz.id,
      label: `Quiz ${quizzesAttempted - Math.min(10, quizzesAttempted) + index + 1}`,
      percentage: quiz.percentage,
      scoreText: `${quiz.correctCount}/${quiz.totalQuestions}`,
      completedAt: quiz.completedAt,
      documentName: quiz.documentName,
    }));

  return {
    quizzesAttempted,
    totalQuestionsAnswered,
    totalCorrect,
    totalIncorrect,
    averageScorePercentage,
    overallAccuracyPercentage,
    recentQuizzes: quizzes.slice(0, 10),
    chartPoints,
    topicStats,
    weakTopics,
    recommendedRevision,
  };
}
