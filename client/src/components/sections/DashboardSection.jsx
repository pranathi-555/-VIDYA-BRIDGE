import {
  ArrowRight,
  Award,
  BarChart3,
  ClipboardCheck,
  FileText,
  HelpCircle,
  MessageSquareText,
  Sparkles,
  Target,
} from 'lucide-react';
import { RECENT_MATERIALS, TUTOR_PRESETS } from '../../data/mockData';
import { formatFileSize } from '../../services/pdfService';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

export function DashboardSection({
  studyDocument,
  progressSummary,
  onNavigate,
  onLaunchTutorPreset,
}) {
  const quizzesAttempted = progressSummary?.quizzesAttempted || 0;
  const totalQuestionsAnswered = progressSummary?.totalQuestionsAnswered || 0;
  const averageScorePercentage = progressSummary?.averageScorePercentage || 0;
  const overallAccuracyPercentage =
    progressSummary?.overallAccuracyPercentage || 0;

  return (
    <div className="section-stack">
      <section className="welcome-banner" aria-label="Welcome overview">
        <div>
          <div className="welcome-tagline">
            <Sparkles size={14} aria-hidden="true" />
            <span>Learn Without Language Barriers.</span>
          </div>
          <h1>Welcome back to VIDYA BRIDGE</h1>
          <p>
            Your adaptive, multilingual AI learning companion. Upload study PDFs to
            extract page-by-page text, switch seamlessly between English and Telugu,
            and practice at your own pace.
          </p>
        </div>
        <div className="welcome-actions">
          <button
            type="button"
            className="btn btn-white"
            onClick={() => onNavigate('ai-tutor')}
          >
            <MessageSquareText size={17} aria-hidden="true" />
            <span>Open AI Learning Tutor</span>
          </button>
          <button
            type="button"
            className="btn btn-translucent"
            onClick={() => onNavigate('study-material')}
          >
            <span>{studyDocument ? 'View Uploaded PDF' : 'Upload Study PDF'}</span>
          </button>
        </div>
      </section>

      <section aria-label="Overview of learning activities">
        <div className="card-header">
          <div>
            <h2 className="card-title">Learning Activity Overview</h2>
            <p className="card-description">
              Live progress summary from your completed Practice Quizzes
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.84rem' }}
            onClick={() => onNavigate('learning-progress')}
          >
            <BarChart3 size={15} aria-hidden="true" />
            <span>View Full Progress</span>
          </button>
        </div>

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
              {quizzesAttempted > 0
                ? 'Saved locally in browser'
                : 'No quizzes completed yet'}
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
              {progressSummary?.totalCorrect || 0} correct ·{' '}
              {progressSummary?.totalIncorrect || 0} incorrect
            </div>
          </Card>

          <Card padded={false} className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Average Score</span>
              <span className="stat-icon" aria-hidden="true">
                <Award size={18} />
              </span>
            </div>
            <div className="stat-value">{averageScorePercentage}%</div>
            <div className="stat-meta">
              {quizzesAttempted > 0
                ? `Overall accuracy: ${overallAccuracyPercentage}%`
                : 'Complete a quiz to track scores'}
            </div>
          </Card>

          <Card padded={false} className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Weak Topics</span>
              <span className="stat-icon" aria-hidden="true">
                <Target size={18} />
              </span>
            </div>
            <div className="stat-value">
              {progressSummary?.weakTopics?.length || 0}
            </div>
            <div className="stat-meta">
              {progressSummary?.weakTopics?.length > 0
                ? `Top: ${progressSummary.weakTopics[0].topic}`
                : 'No weak topics flagged'}
            </div>
          </Card>
        </div>
      </section>

      <div className="grid-two-col">
        <Card>
          <div className="card-header">
            <div>
              <h2 className="card-title">Recently Studied Materials</h2>
              <p className="card-description">
                Your recently uploaded PDF and sample study documents
              </p>
            </div>
            <Badge variant={studyDocument ? 'success' : 'neutral'}>
              {studyDocument ? '1 Uploaded PDF' : 'Sample List'}
            </Badge>
          </div>

          <div className="material-list">
            {studyDocument ? (
              <div className="material-item material-item-highlight">
                <div className="material-info">
                  <div className="material-icon" aria-hidden="true">
                    <FileText size={18} />
                  </div>
                  <div>
                    <div className="material-title">{studyDocument.fileName}</div>
                    <div className="material-meta">
                      {formatFileSize(studyDocument.fileSize)} ·{' '}
                      {studyDocument.totalPages}{' '}
                      {studyDocument.totalPages === 1 ? 'page' : 'pages'} ·{' '}
                      {studyDocument.extractionStatus} · Uploaded{' '}
                      {studyDocument.uploadedAt}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onNavigate('study-material')}
                >
                  <span>Open</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {RECENT_MATERIALS.map((item) => (
              <div key={item.id} className="material-item">
                <div className="material-info">
                  <div className="material-icon" aria-hidden="true">
                    <FileText size={18} />
                  </div>
                  <div>
                    <div className="material-title">{item.title}</div>
                    <div className="material-meta">
                      {item.subject} · {item.language} · {item.lastStudied}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onNavigate('study-material')}
                  aria-label={`Inspect ${item.title} in Study Material`}
                >
                  <span>View</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="card-header">
            <div>
              <h2 className="card-title">Quick Access · AI Tutor</h2>
              <p className="card-description">
                Jump directly into the tutor workspace with your preferred language
                and level
              </p>
            </div>
            <Badge variant="info">Gemini AI</Badge>
          </div>

          <div className="quick-tutor-box">
            <div className="preset-grid">
              {TUTOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-btn"
                  onClick={() =>
                    onLaunchTutorPreset(preset.language, preset.difficulty)
                  }
                >
                  <div>
                    <strong>{preset.title}</strong>
                    <span>{preset.description}</span>
                  </div>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('ai-tutor')}
            >
              <MessageSquareText size={17} aria-hidden="true" />
              <span>Launch AI Learning Tutor</span>
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
