import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  MessageSquareText,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

function formatQuizDate(isoString) {
  if (!isoString) return 'Unknown date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LearningProgressSection({
  progressSummary,
  onResetProgress,
  onReviseTopic,
  onNavigate,
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const resetButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const wasConfirmOpenRef = useRef(false);

  useEffect(() => {
    const rootEl =
      typeof document !== 'undefined' ? document.getElementById('root') : null;

    if (confirmReset) {
      wasConfirmOpenRef.current = true;
      const hadInert = rootEl?.hasAttribute('inert') ?? false;
      const prevAriaHidden = rootEl?.getAttribute('aria-hidden') ?? null;

      if (rootEl) {
        rootEl.setAttribute('inert', '');
        rootEl.setAttribute('aria-hidden', 'true');
      }

      const focusFrameId = requestAnimationFrame(() => {
        if (cancelButtonRef.current && typeof cancelButtonRef.current.focus === 'function') {
          cancelButtonRef.current.focus();
        } else {
          dialogRef.current?.querySelector('button:not([disabled])')?.focus();
        }
      });

      const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          setConfirmReset(false);
          return;
        }

        if (event.key !== 'Tab') return;

        const dialogEl = dialogRef.current;
        if (!dialogEl) return;

        const focusables = Array.from(
          dialogEl.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey) {
          if (
            document.activeElement === first ||
            !dialogEl.contains(document.activeElement)
          ) {
            event.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !dialogEl.contains(document.activeElement)
        ) {
          event.preventDefault();
          first.focus();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        cancelAnimationFrame(focusFrameId);
        document.removeEventListener('keydown', handleKeyDown);
        if (rootEl) {
          if (!hadInert) {
            rootEl.removeAttribute('inert');
          }
          if (prevAriaHidden === null) {
            rootEl.removeAttribute('aria-hidden');
          } else {
            rootEl.setAttribute('aria-hidden', prevAriaHidden);
          }
        }
      };
    }

    if (wasConfirmOpenRef.current) {
      wasConfirmOpenRef.current = false;
      const restoreFrameId = requestAnimationFrame(() => {
        if (
          resetButtonRef.current &&
          typeof document !== 'undefined' &&
          document.body.contains(resetButtonRef.current)
        ) {
          resetButtonRef.current.focus();
        } else if (typeof document !== 'undefined') {
          document.getElementById('workspace-main')?.focus();
        }
      });
      return () => cancelAnimationFrame(restoreFrameId);
    }

    return undefined;
  }, [confirmReset]);

  const {
    quizzesAttempted,
    totalQuestionsAnswered,
    totalCorrect,
    totalIncorrect,
    averageScorePercentage,
    overallAccuracyPercentage,
    recentQuizzes,
    chartPoints,
    topicStats,
    weakTopics,
    recommendedRevision,
  } = progressSummary;

  const hasData = quizzesAttempted > 0;

  const handleConfirmReset = () => {
    onResetProgress();
    setConfirmReset(false);
  };

  return (
    <div className="section-stack">
      <SectionHeader
        title="Learning Progress"
        subtitle="Real-time quiz performance, weak topic detection, and revision recommendations saved locally in your browser."
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Badge variant={hasData ? 'success' : 'neutral'}>
              {hasData ? 'Saved Locally' : 'No Quizzes Yet'}
            </Badge>
            {hasData ? (
              <button
                ref={resetButtonRef}
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmReset(true)}
                aria-haspopup="dialog"
                aria-expanded={confirmReset}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>Reset Progress</span>
              </button>
            ) : null}
          </div>
        }
      />

      {confirmReset && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="modal-backdrop"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  setConfirmReset(false);
                }
              }}
            >
              <div
                ref={dialogRef}
                className="modal-dialog"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="reset-progress-dialog-title"
                aria-describedby="reset-progress-dialog-desc"
              >
                <div className="modal-dialog-header">
                  <span className="modal-dialog-icon" aria-hidden="true">
                    <AlertTriangle size={20} />
                  </span>
                  <div>
                    <h2 id="reset-progress-dialog-title" className="modal-dialog-title">
                      Reset All Learning Progress?
                    </h2>
                    <p id="reset-progress-dialog-desc" className="modal-dialog-desc">
                      This will permanently clear your {quizzesAttempted} completed
                      quiz {quizzesAttempted === 1 ? 'record' : 'records'}, score
                      chart, and weak-topic tracking from this browser.
                    </p>
                  </div>
                </div>
                <div className="modal-dialog-actions">
                  <button
                    ref={cancelButtonRef}
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleConfirmReset}
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <div className="grid-stats">
        <Card padded={false} className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Quizzes Attempted</span>
            <span className="stat-icon" aria-hidden="true">
              <ClipboardCheck size={18} />
            </span>
          </div>
          <div className="stat-value">{quizzesAttempted}</div>
          <div className="stat-meta">
            {hasData ? 'Completed quizzes saved locally' : 'Complete a quiz to begin'}
          </div>
        </Card>

        <Card padded={false} className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Questions Answered</span>
            <span className="stat-icon" aria-hidden="true">
              <HelpCircle size={18} />
            </span>
          </div>
          <div className="stat-value">{totalQuestionsAnswered}</div>
          <div className="stat-meta">
            {totalCorrect} correct · {totalIncorrect} incorrect
          </div>
        </Card>

        <Card padded={false} className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Average Quiz Score</span>
            <span className="stat-icon" aria-hidden="true">
              <Award size={18} />
            </span>
          </div>
          <div className="stat-value">{averageScorePercentage}%</div>
          <div className="stat-meta">
            {hasData
              ? `Mean score across ${quizzesAttempted} ${
                  quizzesAttempted === 1 ? 'quiz' : 'quizzes'
                }`
              : 'No quiz scores recorded yet'}
          </div>
        </Card>

        <Card padded={false} className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Accuracy Percentage</span>
            <span className="stat-icon" aria-hidden="true">
              <Target size={18} />
            </span>
          </div>
          <div className="stat-value">{overallAccuracyPercentage}%</div>
          <div className="stat-meta">
            {hasData
              ? `${totalCorrect} of ${totalQuestionsAnswered} answers correct`
              : 'Calculated from your quiz answers'}
          </div>
        </Card>
      </div>

      {!hasData ? (
        <Card>
          <div className="chat-empty" style={{ padding: '28px 16px' }}>
            <div className="chat-empty-icon" aria-hidden="true">
              <BarChart3 size={26} />
            </div>
            <h2>No Quiz Progress Recorded Yet</h2>
            <p>
              Complete a quiz in <strong>Practice Quiz</strong> to start tracking
              your real quiz scores, progress chart, weak topics, and revision
              recommendations. Your progress persists across browser refreshes.
            </p>
            <div style={{ marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('practice-quiz')}
              >
                <HelpCircle size={16} aria-hidden="true" />
                <span>Go to Practice Quiz</span>
              </button>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid-two-col">
            <Card>
              <div className="card-header">
                <div>
                  <h2 className="card-title">Quiz Score Progress Chart</h2>
                  <p className="card-description">
                    Accuracy percentage across your recent quiz attempts (up to 10)
                  </p>
                </div>
                <Badge variant="info">
                  {chartPoints.length}{' '}
                  {chartPoints.length === 1 ? 'Attempt' : 'Attempts'}
                </Badge>
              </div>

              <div
                className="progress-chart"
                role="img"
                aria-label={`Bar chart showing quiz scores: ${chartPoints
                  .map((pt) => `${pt.label} ${pt.percentage}%`)
                  .join(', ')}`}
              >
                <div className="chart-bars">
                  {chartPoints.map((point) => (
                    <div key={point.id} className="chart-bar-col">
                      <span className="chart-bar-pct">{point.percentage}%</span>
                      <div className="chart-bar-track">
                        <div
                          className={`chart-bar-fill ${
                            point.percentage >= 75
                              ? 'high'
                              : point.percentage >= 50
                                ? 'mid'
                                : 'low'
                          }`}
                          style={{
                            height: `${Math.max(6, point.percentage)}%`,
                          }}
                          title={`${point.label}: ${point.scoreText} (${point.percentage}%)`}
                        />
                      </div>
                      <span className="chart-bar-label">{point.label}</span>
                      <span className="chart-bar-score">{point.scoreText}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <div className="card-header">
                <div>
                  <h2 className="card-title">Weak Topics &amp; Revision Plan</h2>
                  <p className="card-description">
                    Topics with missed answers recommended for targeted revision
                  </p>
                </div>
                <Badge variant={weakTopics.length > 0 ? 'warning' : 'success'}>
                  {weakTopics.length > 0
                    ? `${weakTopics.length} Weak ${
                        weakTopics.length === 1 ? 'Topic' : 'Topics'
                      }`
                    : 'All Strong'}
                </Badge>
              </div>

              {recommendedRevision.length === 0 ? (
                <div className="notice-banner notice-info" role="status">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <div>
                    <strong>No Weak Topics Detected</strong>
                    <span>
                      Your accuracy is strong across all attempted topics so far.
                      Keep testing yourself with harder levels!
                    </span>
                  </div>
                </div>
              ) : (
                <div className="weak-topic-list">
                  {recommendedRevision.map((item) => (
                    <div key={item.topic} className="weak-topic-card">
                      <div className="topic-row-top">
                        <div>
                          <div className="topic-title">{item.topic}</div>
                          <div className="topic-sub">
                            {item.reason}
                            {item.pages.length > 0
                              ? ` · Revise ${
                                  item.pages.length === 1 ? 'Page' : 'Pages'
                                } ${item.pages.slice(0, 4).join(', ')}`
                              : ''}
                          </div>
                        </div>
                        <Badge variant="warning">{item.accuracy}%</Badge>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                          onClick={() => onReviseTopic(item.topic, item.pages)}
                        >
                          <MessageSquareText size={14} aria-hidden="true" />
                          <span>Revise with AI Tutor</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                          onClick={() => onNavigate('practice-quiz')}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          <span>Practice Quiz</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid-two-col">
            <Card>
              <div className="card-header">
                <div>
                  <h2 className="card-title">Recent Quiz History</h2>
                  <p className="card-description">
                    Your latest completed quizzes with date, score, and question count
                  </p>
                </div>
                <Badge variant="neutral">Latest {recentQuizzes.length}</Badge>
              </div>

              <div className="history-list">
                {recentQuizzes.map((quiz) => (
                  <div key={quiz.id} className="history-item">
                    <div className="material-info">
                      <div className="material-icon" aria-hidden="true">
                        <BookOpen size={18} />
                      </div>
                      <div>
                        <div className="material-title">{quiz.documentName}</div>
                        <div className="material-meta">
                          {formatQuizDate(quiz.completedAt)} · {quiz.language} ·{' '}
                          {quiz.level} · {quiz.totalQuestions} questions
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '0.94rem' }}>
                        {quiz.correctCount} / {quiz.totalQuestions}
                      </strong>
                      <Badge
                        variant={
                          quiz.percentage >= 75
                            ? 'success'
                            : quiz.percentage >= 50
                              ? 'info'
                              : 'warning'
                        }
                      >
                        {quiz.percentage}%
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="card-header">
                <div>
                  <h2 className="card-title">Topic Accuracy Breakdown</h2>
                  <p className="card-description">
                    Performance per topic aggregated across your completed quizzes
                  </p>
                </div>
                <Badge variant="info">{topicStats.length} Topics</Badge>
              </div>

              <div className="topic-list">
                {topicStats.slice(0, 8).map((topic) => (
                  <div key={topic.topic} className="topic-row">
                    <div className="topic-row-top">
                      <div>
                        <div className="topic-title">{topic.topic}</div>
                        <div className="topic-sub">
                          {topic.correct} correct · {topic.incorrect} incorrect ·{' '}
                          {topic.total}{' '}
                          {topic.total === 1 ? 'question' : 'questions'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Badge
                          variant={
                            topic.accuracy >= 75
                              ? 'success'
                              : topic.incorrect > 0
                                ? 'warning'
                                : 'info'
                          }
                        >
                          {topic.accuracy >= 75 ? 'Strong' : 'Needs Review'}
                        </Badge>
                        <strong style={{ fontSize: '0.92rem' }}>
                          {topic.accuracy}%
                        </strong>
                      </div>
                    </div>

                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-label={`${topic.topic} accuracy`}
                      aria-valuenow={topic.accuracy}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${topic.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
