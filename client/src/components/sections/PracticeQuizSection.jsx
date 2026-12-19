import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Info,
  Languages,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { generateQuiz } from '../../services/tutorService';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

const LANGUAGES = [
  { value: 'English', label: 'English' },
  { value: 'Telugu', label: 'తెలుగు (Telugu)' },
];

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced', 'Mixed'];
const QUESTION_TYPES = ['Multiple Choice', 'True/False', 'Mixed'];
const PRESET_COUNTS = [5, 10, 15, 20, 25, 50, 100];

function getMixedSummaryText(total) {
  if (total <= 1) return `0 Beginner · ${total} Intermediate · 0 Advanced`;
  if (total === 2) return '1 Beginner · 1 Intermediate · 0 Advanced';
  const b = Math.round(total * 0.25);
  const a = Math.round(total * 0.25);
  const i = total - b - a;
  return `${b} Beginner · ${i} Intermediate · ${a} Advanced`;
}

function getPerformanceSummary(score, total, language) {
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

  if (language === 'Telugu') {
    if (percentage >= 80) {
      return 'అద్భుతమైన ప్రదర్శన! మీరు అప్‌లోడ్ చేసిన PDF లోని విషయాలను చాలా బాగా అర్థం చేసుకున్నారు.';
    }
    if (percentage >= 60) {
      return 'మంచి ప్రయత్నం! మరికొంత స్పష్టత కోసం తప్పుగా ఉన్న ప్రశ్నల వివరణలను మళ్ళీ చదవండి.';
    }
    return 'మంచి ఆరంభం! PDF పేజీలను మరియు AI Tutor వివరణలను మరోసారి చూసి మళ్ళీ ప్రయత్నించండి.';
  }

  if (percentage >= 80) {
    return 'Excellent mastery! You demonstrated strong comprehension of the uploaded study material.';
  }
  if (percentage >= 60) {
    return 'Good progress! Review the explanations for any missed questions to strengthen your understanding.';
  }
  return 'Keep practicing! Revisit the referenced PDF pages or ask the AI Learning Tutor for help, then try another quiz.';
}

export function PracticeQuizSection({
  studyDocument,
  documentIndex,
  onIndexRecovered,
  language,
  onChangeLanguage,
  difficulty,
  onChangeDifficulty,
  questionType,
  onChangeQuestionType,
  questionCount,
  onChangeQuestionCount,
  quizSession,
  onQuizSessionChange,
  onQuizCompleted,
  onNavigate,
}) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [lastAttemptParams, setLastAttemptParams] = useState(null);
  const [isCustomCount, setIsCustomCount] = useState(
    !PRESET_COUNTS.includes(questionCount)
  );
  const [customCountInput, setCustomCountInput] = useState(String(questionCount));

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const optionRefs = useRef({});

  useEffect(() => {
    if (!isGenerating) return undefined;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isGenerating]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const hasUsablePdf = Boolean(studyDocument && studyDocument.hasSelectableText);

  const parsedCustomCount = Number(customCountInput);
  const isCustomValid =
    Number.isInteger(parsedCustomCount) &&
    parsedCustomCount >= 1 &&
    parsedCustomCount <= 100;

  const activeTargetCount = isCustomCount ? parsedCustomCount : questionCount;

  const handleSelectPresetCount = (cnt) => {
    setIsCustomCount(false);
    setCustomCountInput(String(cnt));
    onChangeQuestionCount(cnt);
    setErrorMessage('');
  };

  const handleEnableCustomCount = () => {
    setIsCustomCount(true);
    setCustomCountInput(String(questionCount));
    setErrorMessage('');
  };

  const handleCustomInputChange = (event) => {
    const raw = event.target.value;
    setCustomCountInput(raw);
    const num = Number(raw);
    if (Number.isInteger(num) && num >= 1 && num <= 100) {
      onChangeQuestionCount(num);
    }
  };

  const runQuizGeneration = async ({
    targetLanguage,
    targetDifficulty,
    targetType,
    targetCount,
    previousQuestions = [],
  }) => {
    if (!hasUsablePdf || inFlightRef.current) return;

    if (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > 100) {
      setErrorMessage('Please enter a custom question count between 1 and 100.');
      return;
    }

    inFlightRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage('');
    setLastAttemptParams({
      targetLanguage,
      targetDifficulty,
      targetType,
      targetCount,
      previousQuestions,
    });
    setElapsedSeconds(0);
    setGenerationProgress({
      generatedCount: 0,
      targetCount,
      batchIndex: 0,
      totalBatches: Math.ceil(targetCount / 5),
      currentLevel: targetDifficulty === 'Mixed' ? 'Beginner' : targetDifficulty,
    });
    setIsGenerating(true);
    setLiveAnnouncement(
      `Quiz generation started for ${targetCount} ${
        targetCount === 1 ? 'question' : 'questions'
      }.`
    );

    try {
      const data = await generateQuiz({
        language: targetLanguage,
        level: targetDifficulty,
        questionType: targetType,
        questionCount: targetCount,
        studyDocument,
        previousQuestions,
        onProgress: (progress) => setGenerationProgress(progress),
        onIndexRecovered,
        signal: controller.signal,
      });

      onQuizSessionChange({
        sessionId: `quiz-${Date.now()}`,
        recorded: false,
        questions: data.questions,
        difficultyCounts: data.difficultyCounts,
        typeCounts: data.typeCounts,
        questionType: data.questionType,
        language: data.language,
        level: data.level,
        model: data.model,
        documentName: data.documentName,
        retrievalMode: data.retrievalMode,
        clientDurationMs: data.clientDurationMs,
        currentIndex: 0,
        selectedAnswers: {},
        submittedAnswers: {},
        showSummary: false,
      });
      setLiveAnnouncement(
        `Quiz generation completed. ${data.questions.length} ${
          data.questions.length === 1 ? 'question' : 'questions'
        } ready.`
      );
    } catch (error) {
      if (error?.code === 'REQUEST_CANCELLED') {
        setErrorMessage('Quiz generation was cancelled. You can try again anytime.');
        setLiveAnnouncement('Quiz generation cancelled.');
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Unable to generate quiz questions from the uploaded PDF.'
        );
        setLiveAnnouncement('Quiz generation failed.');
      }
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleGenerateClick = () => {
    runQuizGeneration({
      targetLanguage: language,
      targetDifficulty: difficulty,
      targetType: questionType,
      targetCount: activeTargetCount,
      previousQuestions: [],
    });
  };

  const handleTryAgain = () => {
    const previousQuestions = quizSession?.questions
      ? quizSession.questions.map((q) => q.question)
      : [];

    runQuizGeneration({
      targetLanguage: language,
      targetDifficulty: difficulty,
      targetType: questionType,
      targetCount: activeTargetCount,
      previousQuestions,
    });
  };

  const handleRetry = () => {
    if (!lastAttemptParams) {
      handleGenerateClick();
      return;
    }
    runQuizGeneration(lastAttemptParams);
  };

  const handleCancel = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleSelectOption = (questionId, optionKey) => {
    if (!quizSession) return;
    if (quizSession.submittedAnswers[questionId]) return;

    const currentQ = quizSession.questions.find((q) => q.id === questionId);
    const chosenOpt = currentQ?.options?.find((o) => o.key === optionKey);
    setLiveAnnouncement(
      chosenOpt
        ? `Selected option ${chosenOpt.key}: ${chosenOpt.text}`
        : `Selected option ${optionKey}`
    );

    onQuizSessionChange({
      ...quizSession,
      selectedAnswers: {
        ...quizSession.selectedAnswers,
        [questionId]: optionKey,
      },
    });
  };

  const handleOptionKeyDown = (event, optionIndex, question) => {
    if (!question?.options?.length) return;
    if (quizSession?.submittedAnswers?.[question.id]) return;

    const totalOptions = question.options.length;
    let nextIndex = null;

    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (optionIndex + 1) % totalOptions;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (optionIndex - 1 + totalOptions) % totalOptions;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = totalOptions - 1;
    }

    if (nextIndex === null) return;

    event.preventDefault();
    const nextOption = question.options[nextIndex];
    handleSelectOption(question.id, nextOption.key);
    optionRefs.current[nextOption.key]?.focus();
  };

  const handleSubmitCurrentAnswer = () => {
    if (!quizSession) return;
    const currentQ = quizSession.questions[quizSession.currentIndex];
    const selectedKey = quizSession.selectedAnswers[currentQ.id];
    if (!selectedKey || quizSession.submittedAnswers[currentQ.id]) return;

    const isAnswerCorrect = selectedKey === currentQ.correctAnswer;
    const correctOpt = currentQ.options?.find(
      (o) => o.key === currentQ.correctAnswer
    );
    const correctLabel =
      correctOpt && correctOpt.text !== currentQ.correctAnswer
        ? `${currentQ.correctAnswer} — ${correctOpt.text}`
        : currentQ.correctAnswer;
    setLiveAnnouncement(
      isAnswerCorrect
        ? `Correct answer! ${correctLabel}.`
        : `Incorrect answer. You selected ${selectedKey}. Correct answer is ${correctLabel}.`
    );

    const nextSubmitted = {
      ...quizSession.submittedAnswers,
      [currentQ.id]: selectedKey,
    };

    const allAnswered =
      Object.keys(nextSubmitted).length === quizSession.questions.length;
    const shouldRecordNow = allAnswered && !quizSession.recorded;

    const nextSession = {
      ...quizSession,
      submittedAnswers: nextSubmitted,
      recorded: quizSession.recorded || shouldRecordNow,
    };

    onQuizSessionChange(nextSession);

    if (shouldRecordNow && typeof onQuizCompleted === 'function') {
      onQuizCompleted(nextSession);
    }
  };

  const handlePreviousQuestion = () => {
    if (!quizSession || quizSession.currentIndex === 0) return;
    onQuizSessionChange({
      ...quizSession,
      currentIndex: quizSession.currentIndex - 1,
    });
  };

  const handleNextOrFinish = () => {
    if (!quizSession) return;
    const isLast = quizSession.currentIndex >= quizSession.questions.length - 1;
    if (isLast) {
      const completedSession = {
        ...quizSession,
        recorded: true,
        showSummary: true,
      };
      onQuizSessionChange(completedSession);
      if (!quizSession.recorded && typeof onQuizCompleted === 'function') {
        onQuizCompleted(completedSession);
      }
    } else {
      onQuizSessionChange({
        ...quizSession,
        currentIndex: quizSession.currentIndex + 1,
      });
    }
  };

  const renderControlsCard = () => {
    const progressPct =
      generationProgress && generationProgress.targetCount > 0
        ? Math.round(
            (generationProgress.generatedCount / generationProgress.targetCount) * 100
          )
        : 0;

    return (
      <Card>
        <div className="quiz-controls-stack">
          <div className="tutor-controls" style={{ paddingBottom: 14 }}>
            <div className="control-group">
              <span className="control-label">
                <Languages
                  size={15}
                  style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  aria-hidden="true"
                />
                Language:
              </span>
              <div className="segmented" role="group" aria-label="Quiz language">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`segmented-btn ${
                      language === item.value ? 'active' : ''
                    }`}
                    onClick={() => onChangeLanguage(item.value)}
                    aria-pressed={language === item.value}
                    disabled={isGenerating}
                  >
                    {item.value === 'Telugu' ? (
                      <>
                        <span lang="te">తెలుగు</span> (Telugu)
                      </>
                    ) : (
                      item.label
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <span className="control-label">
                <SlidersHorizontal
                  size={15}
                  style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  aria-hidden="true"
                />
                Difficulty:
              </span>
              <div className="segmented" role="group" aria-label="Quiz difficulty">
                {DIFFICULTIES.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`segmented-btn ${difficulty === level ? 'active' : ''}`}
                    onClick={() => onChangeDifficulty(level)}
                    aria-pressed={difficulty === level}
                    disabled={isGenerating}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <span className="control-label">Question Type:</span>
              <div className="segmented" role="group" aria-label="Question type">
                {QUESTION_TYPES.map((qType) => (
                  <button
                    key={qType}
                    type="button"
                    className={`segmented-btn ${
                      questionType === qType ? 'active' : ''
                    }`}
                    onClick={() => onChangeQuestionType(qType)}
                    aria-pressed={questionType === qType}
                    disabled={isGenerating}
                  >
                    {qType}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="quiz-count-row">
            <span className="control-label">Question Count:</span>
            <div className="segmented" role="group" aria-label="Question count presets">
              {PRESET_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  className={`segmented-btn ${
                    !isCustomCount && questionCount === cnt ? 'active' : ''
                  }`}
                  onClick={() => handleSelectPresetCount(cnt)}
                  aria-pressed={!isCustomCount && questionCount === cnt}
                  disabled={isGenerating}
                >
                  {cnt}
                </button>
              ))}
              <button
                type="button"
                className={`segmented-btn ${isCustomCount ? 'active' : ''}`}
                onClick={handleEnableCustomCount}
                aria-pressed={isCustomCount}
                disabled={isGenerating}
              >
                Custom
              </button>
            </div>

            {isCustomCount ? (
              <div className="custom-count-wrap">
                <label htmlFor="custom-quiz-count" className="sr-only">
                  Custom number of questions (1 to 100)
                </label>
                <input
                  id="custom-quiz-count"
                  type="number"
                  min={1}
                  max={100}
                  value={customCountInput}
                  onChange={handleCustomInputChange}
                  disabled={isGenerating}
                  className="custom-count-input"
                  placeholder="1-100"
                />
                <span className="card-description" style={{ marginTop: 0 }}>
                  {isCustomValid ? 'questions (1–100)' : 'Enter 1 to 100'}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge variant="accent">
              <FileText size={13} aria-hidden="true" />
              <span>
                Source PDF: {studyDocument.fileName} (
                {studyDocument.totalPages.toLocaleString()}{' '}
                {studyDocument.totalPages === 1 ? 'page' : 'pages'})
              </span>
            </Badge>
            {documentIndex ? (
              <Badge variant="info">
                {documentIndex.retrievalMode === 'semantic-embeddings'
                  ? 'Semantic Index'
                  : documentIndex.retrievalMode === 'hybrid-bm25-semantic'
                    ? 'Hybrid BM25 + Semantic'
                    : 'Keyword BM25 Index'}
              </Badge>
            ) : null}
            {difficulty === 'Mixed' && (!isCustomCount || isCustomValid) ? (
              <Badge variant="neutral">
                {getMixedSummaryText(activeTargetCount)}
              </Badge>
            ) : null}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={quizSession ? handleTryAgain : handleGenerateClick}
            disabled={isGenerating || (isCustomCount && !isCustomValid)}
          >
            {isGenerating ? (
              <>
                <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                <span>
                  Generating {generationProgress?.generatedCount ?? 0}/
                  {activeTargetCount}... ({elapsedSeconds}s)
                </span>
              </>
            ) : (
              <>
                <Sparkles size={16} aria-hidden="true" />
                <span>
                  {quizSession
                    ? `Generate New ${
                        isCustomCount && !isCustomValid ? '' : `${activeTargetCount}-`
                      }Question Quiz`
                    : `Generate ${
                        isCustomCount && !isCustomValid ? '' : `${activeTargetCount}-`
                      }Question Quiz`}
                </span>
              </>
            )}
          </button>
        </div>

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {isGenerating && generationProgress ? (
          <div className="upload-progress-box">
            <div className="upload-progress-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={15} className="spin-icon" aria-hidden="true" />
                <span>
                  Generating {generationProgress.generatedCount}/
                  {generationProgress.targetCount} questions (Batch{' '}
                  {Math.min(
                    generationProgress.batchIndex + 1,
                    generationProgress.totalBatches
                  )}{' '}
                  of {generationProgress.totalBatches} · {generationProgress.currentLevel}
                  ) — {elapsedSeconds}s
                </span>
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={handleCancel}
              >
                <XCircle size={14} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Quiz batch generation progress"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="progress-fill"
                style={{ width: `${Math.max(5, progressPct)}%` }}
              />
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            className="tutor-error-banner"
            style={{ marginTop: 16, marginBottom: 0 }}
            role="alert"
          >
            <AlertCircle
              size={18}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <div style={{ flex: 1 }}>
              <strong>Quiz Generation Error</strong>
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.82rem', flexShrink: 0 }}
              onClick={handleRetry}
              disabled={isGenerating}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}
      </Card>
    );
  };

  const renderQuizBody = () => {
    if (!quizSession || isGenerating) return null;

    const sessionLangAttr =
      quizSession.language === 'Telugu' ? 'te' : undefined;

    if (quizSession.showSummary) {
      const total = quizSession.questions.length;
      const correctCount = quizSession.questions.filter(
        (q) => quizSession.submittedAnswers[q.id] === q.correctAnswer
      ).length;
      const incorrectCount = total - correctCount;
      const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
      const performanceMessage = getPerformanceSummary(
        correctCount,
        total,
        quizSession.language
      );

      const difficultyBreakdown = ['Beginner', 'Intermediate', 'Advanced']
        .map((diff) => {
          const qs = quizSession.questions.filter((q) => q.difficulty === diff);
          if (qs.length === 0) return null;
          const right = qs.filter(
            (q) => quizSession.submittedAnswers[q.id] === q.correctAnswer
          ).length;
          return { diff, right, total: qs.length };
        })
        .filter(Boolean);

      const typeBreakdown = ['Multiple Choice', 'True/False']
        .map((qt) => {
          const qs = quizSession.questions.filter(
            (q) => (q.questionType || 'Multiple Choice') === qt
          );
          if (qs.length === 0) return null;
          return { qt, total: qs.length };
        })
        .filter(Boolean);

      return (
        <div className="section-stack">
          <Card>
            <div className="card-header">
              <div>
                <h2 className="card-title">Quiz Results Summary</h2>
                <p className="card-description">
                  {quizSession.documentName} · {quizSession.language} ·{' '}
                  {quizSession.level} · {quizSession.questionType || 'Multiple Choice'}{' '}
                  ({total} Questions)
                </p>
              </div>
              <Badge variant={percentage >= 60 ? 'success' : 'warning'}>
                <Award size={14} aria-hidden="true" />
                <span>{percentage}% Score</span>
              </Badge>
            </div>

            <div className="quiz-summary-grid">
              <div className="doc-meta-item">
                <span className="doc-meta-label">Total Score</span>
                <strong className="quiz-summary-stat">
                  {correctCount} / {total}
                </strong>
              </div>
              <div className="doc-meta-item">
                <span className="doc-meta-label">Percentage</span>
                <strong className="quiz-summary-stat">{percentage}%</strong>
              </div>
              <div className="doc-meta-item">
                <span className="doc-meta-label">Correct Answers</span>
                <strong
                  className="quiz-summary-stat"
                  style={{ color: 'var(--color-success)' }}
                >
                  {correctCount}
                </strong>
              </div>
              <div className="doc-meta-item">
                <span className="doc-meta-label">Incorrect Answers</span>
                <strong
                  className="quiz-summary-stat"
                  style={{ color: 'var(--color-danger)' }}
                >
                  {incorrectCount}
                </strong>
              </div>
            </div>

            {difficultyBreakdown.length > 1 || typeBreakdown.length > 1 ? (
              <div
                style={{
                  marginTop: 14,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                {difficultyBreakdown.map((item) => (
                  <Badge key={item.diff} variant="info">
                    {item.diff}: {item.right} / {item.total}
                  </Badge>
                ))}
                {typeBreakdown.map((item) => (
                  <Badge key={item.qt} variant="neutral">
                    {item.qt}: {item.total}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="notice-banner notice-info" style={{ marginTop: 16 }} role="status">
              <Info size={18} aria-hidden="true" />
              <div>
                <strong>Performance Feedback</strong>
                <span lang={sessionLangAttr}>{performanceMessage}</span>
              </div>
            </div>

            <div
              style={{
                marginTop: 20,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <span className="card-description" style={{ marginTop: 0 }}>
                Generated by {quizSession.model} in{' '}
                {((quizSession.clientDurationMs || 0) / 1000).toFixed(1)}s
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleTryAgain}
                disabled={isGenerating}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Try Again (New Quiz)</span>
              </button>
            </div>
          </Card>

          <Card>
            <div className="card-header">
              <div>
                <h2 className="card-title">Question Review ({total} Questions)</h2>
                <p className="card-description">
                  Review your submitted answers, question types, difficulty levels,
                  explanations, and PDF source pages.
                </p>
              </div>
            </div>

            <div className="quiz-review-list">
              {quizSession.questions.map((q, idx) => {
                const chosenKey = quizSession.submittedAnswers[q.id];
                const isRight = chosenKey === q.correctAnswer;
                const chosenOption = q.options.find((opt) => opt.key === chosenKey);
                const correctOption = q.options.find(
                  (opt) => opt.key === q.correctAnswer
                );

                return (
                  <article key={q.id} className="quiz-review-item">
                    <div className="quiz-review-header">
                      <strong>Question {idx + 1}</strong>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {q.questionType ? (
                          <Badge variant="neutral">{q.questionType}</Badge>
                        ) : null}
                        {q.difficulty ? (
                          <Badge variant="info">{q.difficulty}</Badge>
                        ) : null}
                        <Badge variant="neutral">
                          {q.sourcePage
                            ? `Source: Page ${q.sourcePage}`
                            : 'Source: Uploaded PDF'}
                        </Badge>
                        <Badge variant={isRight ? 'success' : 'danger'}>
                          {isRight ? 'Correct' : 'Incorrect'}
                        </Badge>
                      </div>
                    </div>
                    <p className="quiz-review-question" lang={sessionLangAttr}>
                      {q.question}
                    </p>
                    <p className="quiz-review-detail">
                      <strong>Your answer:</strong> {chosenKey}
                      {chosenOption && chosenOption.text !== chosenKey ? (
                        <>
                          {' '}
                          — <span lang={sessionLangAttr}>{chosenOption.text}</span>
                        </>
                      ) : (
                        ''
                      )}
                    </p>
                    {!isRight ? (
                      <p className="quiz-review-detail">
                        <strong>Correct answer:</strong> {q.correctAnswer}
                        {correctOption && correctOption.text !== q.correctAnswer ? (
                          <>
                            {' '}
                            — <span lang={sessionLangAttr}>{correctOption.text}</span>
                          </>
                        ) : (
                          ''
                        )}
                      </p>
                    ) : null}
                    <p className="quiz-review-detail">
                      <strong>Explanation:</strong>{' '}
                      <span lang={sessionLangAttr}>{q.explanation}</span>
                    </p>
                  </article>
                );
              })}
            </div>
          </Card>
        </div>
      );
    }

    const currentIndex = quizSession.currentIndex;
    const currentQuestion = quizSession.questions[currentIndex];
    const selectedKey = quizSession.selectedAnswers[currentQuestion.id];
    const submittedKey = quizSession.submittedAnswers[currentQuestion.id];
    const isSubmitted = Boolean(submittedKey);
    const isCorrect = isSubmitted && submittedKey === currentQuestion.correctAnswer;
    const correctOption = currentQuestion.options.find(
      (opt) => opt.key === currentQuestion.correctAnswer
    );
    const isLastQuestion = currentIndex === quizSession.questions.length - 1;
    const answeredCount = Object.keys(quizSession.submittedAnswers).length;
    const answeredPct = Math.round(
      (answeredCount / Math.max(1, quizSession.questions.length)) * 100
    );

    return (
      <Card>
        <div style={{ marginBottom: 16 }}>
          <div
            className="progress-track"
            style={{ height: 6 }}
            role="progressbar"
            aria-label="Quiz completion progress"
            aria-valuenow={answeredPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${answeredPct}%` }} />
          </div>
        </div>
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge variant="info">
              Question {currentIndex + 1} of {quizSession.questions.length}
            </Badge>
            <Badge variant="neutral">{quizSession.language}</Badge>
            <Badge variant="neutral">
              {currentQuestion.difficulty || quizSession.level}
            </Badge>
            <Badge variant="neutral">
              {currentQuestion.questionType || 'Multiple Choice'}
            </Badge>
          </div>
          <Badge variant="accent">
            {currentQuestion.sourcePage
              ? `Source: Page ${currentQuestion.sourcePage}`
              : quizSession.documentName}
          </Badge>
        </div>

        <h2
          style={{ fontSize: '1.15rem', lineHeight: 1.45 }}
          lang={sessionLangAttr}
        >
          {currentQuestion.question}
        </h2>

        <div
          className="quiz-options"
          role="radiogroup"
          aria-label={`Options for question ${currentIndex + 1}`}
        >
          {(() => {
            const selectedIdx = currentQuestion.options.findIndex(
              (o) => o.key === selectedKey
            );
            const activeTabIndex = selectedIdx >= 0 ? selectedIdx : 0;

            return currentQuestion.options.map((option, optionIndex) => {
              const isSelected = selectedKey === option.key;
              const isCorrectOption = option.key === currentQuestion.correctAnswer;
              const isUserWrongChoice =
                isSubmitted && option.key === submittedKey && !isCorrectOption;
              let stateClass = '';
              let srStateLabel = '';

              if (isSubmitted) {
                if (isCorrectOption) {
                  stateClass = 'correct';
                  srStateLabel =
                    option.key === submittedKey
                      ? ' (Your selected answer, Correct)'
                      : ' (Correct answer)';
                } else if (isUserWrongChoice) {
                  stateClass = 'incorrect';
                  srStateLabel = ' (Your selected answer, Incorrect)';
                }
              } else if (isSelected) {
                stateClass = 'selected';
                srStateLabel = ' (Selected)';
              }

              const keyBadge =
                option.key === 'True'
                  ? 'T'
                  : option.key === 'False'
                    ? 'F'
                    : option.key;

              return (
                <button
                  key={option.key}
                  ref={(el) => {
                    if (el) {
                      optionRefs.current[option.key] = el;
                    } else {
                      delete optionRefs.current[option.key];
                    }
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={
                    isSubmitted ? undefined : optionIndex === activeTabIndex ? 0 : -1
                  }
                  disabled={isSubmitted}
                  className={`quiz-option ${stateClass}`}
                  onClick={() => handleSelectOption(currentQuestion.id, option.key)}
                  onKeyDown={(event) =>
                    handleOptionKeyDown(event, optionIndex, currentQuestion)
                  }
                >
                  <span className="quiz-option-key" aria-hidden="true">
                    {keyBadge}
                  </span>
                  <span lang={sessionLangAttr}>{option.text}</span>
                  {srStateLabel ? (
                    <span className="sr-only">{srStateLabel}</span>
                  ) : null}
                </button>
              );
            });
          })()}
        </div>

        {isSubmitted ? (
          <div
            className={`quiz-feedback ${isCorrect ? 'correct' : 'incorrect'}`}
            role="status"
            aria-live="polite"
          >
            <div className="quiz-feedback-title">
              {isCorrect ? (
                <>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>Correct Answer!</span>
                </>
              ) : (
                <>
                  <XCircle size={18} aria-hidden="true" />
                  <span>Incorrect Answer</span>
                </>
              )}
            </div>
            <p className="quiz-feedback-line">
              <strong>Correct Answer:</strong> {currentQuestion.correctAnswer}
              {correctOption && correctOption.text !== currentQuestion.correctAnswer ? (
                <>
                  {' '}
                  — <span lang={sessionLangAttr}>{correctOption.text}</span>
                </>
              ) : (
                ''
              )}
            </p>
            <p className="quiz-feedback-line">
              <strong>Explanation:</strong>{' '}
              <span lang={sessionLangAttr}>{currentQuestion.explanation}</span>
            </p>
            <p className="quiz-feedback-line">
              <strong>Source:</strong>{' '}
              {currentQuestion.sourcePage
                ? `Page ${currentQuestion.sourcePage} of ${quizSession.documentName}`
                : quizSession.documentName}
            </p>
          </div>
        ) : null}

        <div className="quiz-footer">
          <div className="card-description" style={{ marginTop: 0 }}>
            {Object.keys(quizSession.submittedAnswers).length} of{' '}
            {quizSession.questions.length} questions answered
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {currentIndex > 0 ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePreviousQuestion}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span>Previous</span>
              </button>
            ) : null}

            {!isSubmitted ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSubmitCurrentAnswer}
                disabled={!selectedKey}
              >
                <span>Submit Answer</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleNextOrFinish}
              >
                <span>
                  {isLastQuestion ? 'View Final Score' : 'Next Question'}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="section-stack">
      <SectionHeader
        title="Practice Quiz"
        subtitle="Choose 5 to 100 questions (or a custom count), difficulty, question type, and language grounded strictly in your uploaded PDF."
        action={
          <Badge variant={hasUsablePdf ? 'success' : 'warning'}>
            {hasUsablePdf ? 'PDF Quiz Ready' : 'Upload PDF Required'}
          </Badge>
        }
      />

      {!studyDocument ? (
        <Card>
          <div className="chat-empty" style={{ padding: '28px 16px' }}>
            <div className="chat-empty-icon" aria-hidden="true">
              <FileUp size={26} />
            </div>
            <h2>Upload a Study PDF to Generate Your Quiz</h2>
            <p>
              VIDYA BRIDGE generates questions strictly from the text extracted from
              your uploaded PDF—never unrelated or hardcoded questions.
            </p>
            <div style={{ marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('study-material')}
              >
                <FileUp size={16} aria-hidden="true" />
                <span>Go to Study Material</span>
              </button>
            </div>
          </div>
        </Card>
      ) : !studyDocument.hasSelectableText ? (
        <Card>
          <div className="notice-banner" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <strong>No Selectable Text in &ldquo;{studyDocument.fileName}&rdquo;</strong>
              <span>
                This PDF appears to contain scanned images or blank pages and requires
                OCR (not implemented). Please upload a text-based PDF in Study Material.
              </span>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('study-material')}
            >
              <FileUp size={16} aria-hidden="true" />
              <span>Upload Another PDF</span>
            </button>
          </div>
        </Card>
      ) : (
        <>
          {renderControlsCard()}
          {renderQuizBody()}
        </>
      )}
    </div>
  );
}
