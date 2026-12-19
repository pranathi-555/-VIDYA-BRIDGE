import { useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Compass,
  ExternalLink,
  FileSearch,
  FileUp,
  GraduationCap,
  HelpCircle,
  Languages,
  Menu,
  MessageSquareText,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import heroBg from '../../assets/edtech-hero-bg.jpg';
import { useMobileDrawerA11y } from '../../hooks/useMobileDrawerA11y';

const GITHUB_URL = 'https://github.com/pranathi-555/-VIDYA-BRIDGE';

const FEATURES = [
  {
    id: 'ai-tutor',
    icon: MessageSquareText,
    iconClass: 'glass-icon-blue',
    title: 'Bilingual AI Learning Tutor',
    description:
      'Ask technical questions in English or Telugu and switch explanations across Beginner, Intermediate, and Advanced levels.',
    cta: 'Open AI Tutor',
  },
  {
    id: 'study-material',
    icon: FileUp,
    iconClass: 'glass-icon-violet',
    title: '1,000+ Page PDF Extraction',
    description:
      'Client-side batched PDF parsing with pdfjs-dist preserves page numbers, builds sentence-aware chunks, and avoids browser freezes.',
    cta: 'Upload PDF',
  },
  {
    id: 'study-material-search',
    section: 'study-material',
    icon: FileSearch,
    iconClass: 'glass-icon-cyan',
    title: 'Hybrid BM25 + Semantic Search',
    description:
      'Retrieves only the most relevant textbook passages with verified page citations so answers stay grounded in your document.',
    cta: 'Explore Retrieval',
  },
  {
    id: 'practice-quiz',
    icon: HelpCircle,
    iconClass: 'glass-icon-blue',
    title: 'Customizable Practice Quizzes',
    description:
      'Generate 5 to 100 (or custom 1–100) Multiple Choice, True/False, or Mixed questions directly from your uploaded study material.',
    cta: 'Try Practice Quiz',
  },
  {
    id: 'tts',
    section: 'ai-tutor',
    icon: Volume2,
    iconClass: 'glass-icon-violet',
    title: 'Text-to-Speech Playback',
    description:
      'Listen to AI Tutor explanations with Play, Pause, Resume, and Stop controls built on native browser SpeechSynthesis.',
    cta: 'Test Audio Tutor',
  },
  {
    id: 'learning-progress',
    icon: BarChart3,
    iconClass: 'glass-icon-cyan',
    title: 'Real-Time Progress & Weak Topics',
    description:
      'Tracks completed quizzes, accuracy trends, weak topics, and one-click tutor revision plans persistently in your browser.',
    cta: 'View Progress',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Upload Study PDF',
    description:
      'Drag and drop lecture notes or full 1,000+ page textbooks. Text is extracted in batches with original page numbers intact.',
  },
  {
    step: '02',
    title: 'Index for Fast Retrieval',
    description:
      'Passages are chunked with overlap and indexed using Hybrid BM25 + Gemini embeddings so only pertinent excerpts go to AI.',
  },
  {
    step: '03',
    title: 'Learn in English or Telugu',
    description:
      'Query the AI Tutor at Beginner, Intermediate, or Advanced depth, inspect cited pages, and listen via Text-to-Speech.',
  },
  {
    step: '04',
    title: 'Quiz & Improve Weak Areas',
    description:
      'Take PDF-grounded quizzes, review explanations with source pages, and target flagged weak topics in your dashboard.',
  },
];

export function LandingPage({
  onEnterWorkspace,
  studyDocument,
  quizzesAttempted = 0,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileToggleRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  const { isMobile } = useMobileDrawerA11y({
    isOpen: mobileMenuOpen,
    onClose: () => setMobileMenuOpen(false),
    drawerRef: mobileDrawerRef,
    triggerRef: mobileToggleRef,
  });

  const handleOpenSection = (sectionId = 'dashboard') => {
    setMobileMenuOpen(false);
    onEnterWorkspace(sectionId);
  };

  return (
    <div className="landing-shell">
      <a href="#landing-main" className="skip-link">
        Skip to main content
      </a>

      <div className="landing-ambient-bg" aria-hidden="true">
        <div className="landing-orb landing-orb-blue" />
        <div className="landing-orb landing-orb-violet" />
        <div className="landing-grid-overlay" />
      </div>

      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <button
            type="button"
            className="landing-brand"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="VIDYA BRIDGE Home"
          >
            <span className="landing-brand-mark" aria-hidden="true">
              <GraduationCap size={21} />
            </span>
            <span>
              <span className="landing-brand-name">VIDYA BRIDGE</span>
              <span className="landing-brand-sub" style={{ display: 'block' }}>
                Learn Without Language Barriers.
              </span>
            </span>
          </button>

          <nav className="landing-nav-links" aria-label="Landing sections">
            <a href="#features" className="landing-nav-link">
              Features
            </a>
            <a href="#how-it-works" className="landing-nav-link">
              How It Works
            </a>
            <a href="#accessibility" className="landing-nav-link">
              Multilingual &amp; Accessibility
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="landing-nav-link"
            >
              GitHub
            </a>
          </nav>

          <div className="landing-nav-actions">
            <button
              type="button"
              className="landing-btn landing-btn-glass"
              onClick={() => handleOpenSection('ai-tutor')}
            >
              <MessageSquareText size={16} aria-hidden="true" />
              <span>AI Tutor</span>
            </button>
            <button
              type="button"
              className="landing-btn landing-btn-primary"
              onClick={() => handleOpenSection('dashboard')}
            >
              <span>
                {studyDocument || quizzesAttempted > 0
                  ? 'Resume Learning'
                  : 'Start Learning'}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>

          <button
            ref={mobileToggleRef}
            type="button"
            className="landing-mobile-toggle"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="landing-mobile-drawer"
            aria-label="Toggle landing navigation"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div
          ref={mobileDrawerRef}
          id="landing-mobile-drawer"
          className={`landing-mobile-drawer ${mobileMenuOpen ? 'open' : ''}`}
          aria-hidden={isMobile && !mobileMenuOpen ? 'true' : undefined}
          inert={isMobile && !mobileMenuOpen}
        >
          <a
            href="#features"
            className="landing-nav-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            Features
          </a>
          <a
            href="#how-it-works"
            className="landing-nav-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            How It Works
          </a>
          <a
            href="#accessibility"
            className="landing-nav-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            Multilingual &amp; Accessibility
          </a>
          <button
            type="button"
            className="landing-btn landing-btn-primary"
            onClick={() => handleOpenSection('dashboard')}
          >
            <span>Start Learning</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main id="landing-main" tabIndex={-1}>
        <section className="landing-hero" aria-label="Hero">
          <div className="landing-hero-media" aria-hidden="true">
            <img
              src={heroBg}
              alt=""
              className="landing-hero-img"
              loading="eager"
              decoding="async"
            />
            <div className="landing-hero-scrim" />
          </div>

          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <div className="landing-pill">
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  Multilingual AI Learning Platform · English &amp;{' '}
                  <span lang="te">తెలుగు</span>
                </span>
              </div>

              <h1 className="landing-hero-title">
                Learn Beyond Language.{' '}
                <span className="landing-gradient-text">
                  Understand Without Limits.
                </span>
              </h1>

              <p className="landing-hero-subtitle">
                Your AI-powered multilingual learning companion. Upload study
                materials, understand complex concepts in Telugu or English, and
                learn at your own pace.
              </p>

              <div className="landing-hero-ctas">
                <button
                  type="button"
                  className="landing-btn landing-btn-primary landing-btn-lg"
                  onClick={() => handleOpenSection('dashboard')}
                >
                  <span>Start Learning</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
                <a
                  href="#features"
                  className="landing-btn landing-btn-glass landing-btn-lg"
                >
                  <Compass size={18} aria-hidden="true" />
                  <span>Explore Features</span>
                </a>
              </div>

              <div className="landing-trust-row">
                <div className="landing-trust-item">
                  <Languages size={16} aria-hidden="true" />
                  <span>
                    English &amp; Telugu (<span lang="te">తెలుగు</span>)
                  </span>
                </div>
                <div className="landing-trust-item">
                  <BookOpenCheck size={16} aria-hidden="true" />
                  <span>PDF Page Citations</span>
                </div>
                <div className="landing-trust-item">
                  <Volume2 size={16} aria-hidden="true" />
                  <span>Built-in Text-to-Speech</span>
                </div>
              </div>
            </div>

            <div
              className="landing-hero-stage"
              aria-label="Interactive workspace feature previews"
            >
              <button
                type="button"
                className="glass-float-card glass-card-1"
                onClick={() => handleOpenSection('ai-tutor')}
              >
                <div className="glass-card-head">
                  <div className="glass-card-title-wrap">
                    <span className="glass-icon-box glass-icon-blue" aria-hidden="true">
                      <MessageSquareText size={18} />
                    </span>
                    <span className="glass-card-title">AI Learning Tutor</span>
                  </div>
                  <span className="glass-card-tag">Gemini AI · Bilingual</span>
                </div>
                <p className="glass-card-body">
                  Ask textbook or general STEM questions in English or Telugu at
                  Beginner, Intermediate, or Advanced depth with audio playback.
                </p>
                <div className="glass-card-footer">
                  <span>Source: [Page N] Citations</span>
                  <span>·</span>
                  <span>Listen / Pause / Stop</span>
                </div>
              </button>

              <button
                type="button"
                className="glass-float-card glass-card-2"
                onClick={() => handleOpenSection('study-material')}
              >
                <div className="glass-card-head">
                  <div className="glass-card-title-wrap">
                    <span
                      className="glass-icon-box glass-icon-violet"
                      aria-hidden="true"
                    >
                      <FileUp size={18} />
                    </span>
                    <span className="glass-card-title">PDF Learning &amp; Retrieval</span>
                  </div>
                  <span className="glass-card-tag">1,000+ Pages Ready</span>
                </div>
                <p className="glass-card-body">
                  Batched PDF text extraction with Hybrid BM25 + Semantic embedding
                  search keeps large textbooks responsive and accurate.
                </p>
                <div className="glass-card-footer">
                  <span>500–800 Token Chunks</span>
                  <span>·</span>
                  <span>Paginated Viewer</span>
                </div>
              </button>

              <button
                type="button"
                className="glass-float-card glass-card-3"
                onClick={() => handleOpenSection('practice-quiz')}
              >
                <div className="glass-card-head">
                  <div className="glass-card-title-wrap">
                    <span className="glass-icon-box glass-icon-cyan" aria-hidden="true">
                      <HelpCircle size={18} />
                    </span>
                    <span className="glass-card-title">Practice Quiz &amp; Progress</span>
                  </div>
                  <span className="glass-card-tag">5–100 Questions</span>
                </div>
                <p className="glass-card-body">
                  Generate MCQ, True/False, or Mixed quizzes from your PDF, inspect
                  immediate feedback, and track weak topics locally.
                </p>
                <div className="glass-card-footer">
                  <span>Instant Explanations</span>
                  <span>·</span>
                  <span>Weak-Topic Revision</span>
                </div>
              </button>
            </div>
          </div>
        </section>

        <section id="features" className="landing-section">
          <div className="landing-container">
            <div className="landing-section-header">
              <div className="landing-kicker">Platform Capabilities</div>
              <h2>Everything needed to turn dense textbooks into clarity</h2>
              <p>
                Built cleanly around real PDF extraction, hybrid retrieval, Google
                Gemini tutoring, customizable quizzes, and browser-native
                accessibility.
              </p>
            </div>

            <div className="landing-features-grid">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                const targetSection = feature.section || feature.id;
                return (
                  <article key={feature.id} className="landing-feature-card">
                    <span
                      className={`glass-icon-box ${feature.iconClass}`}
                      aria-hidden="true"
                    >
                      <Icon size={20} />
                    </span>
                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>
                    <button
                      type="button"
                      className="landing-feature-action"
                      onClick={() => handleOpenSection(targetSection)}
                    >
                      <span>{feature.cta}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-section landing-section-alt">
          <div className="landing-container">
            <div className="landing-section-header">
              <div className="landing-kicker">How It Works</div>
              <h2>From PDF upload to verified mastery in four steps</h2>
              <p>
                Your documents stay structured page-by-page so every tutor explanation
                and practice question maps back to real study material.
              </p>
            </div>

            <div className="landing-steps-grid">
              {WORKFLOW_STEPS.map((item) => (
                <article key={item.step} className="landing-step-card">
                  <div className="landing-step-num">{item.step}</div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="accessibility" className="landing-section">
          <div className="landing-container">
            <div className="landing-bilingual-grid">
              <div>
                <div className="landing-kicker">
                  Multilingual &amp; Accessible Design
                </div>
                <h2
                  style={{
                    fontSize: 'clamp(1.6rem, 2.8vw, 2.2rem)',
                    fontWeight: 800,
                    marginBottom: 14,
                  }}
                >
                  Study complex engineering &amp; science in English or{' '}
                  <span lang="te">తెలుగు</span>
                </h2>
                <p style={{ color: 'var(--landing-text-muted)', lineHeight: 1.65 }}>
                  Technical textbooks are predominantly published in English, leaving
                  many learners translating concepts mentally. VIDYA BRIDGE pairs
                  accurate document retrieval with bilingual explanations and audio
                  playback.
                </p>

                <div className="landing-bilingual-list">
                  <div className="landing-bilingual-item">
                    <Languages size={18} aria-hidden="true" />
                    <div>
                      <strong>Seamless Bilingual Switching</strong>
                      <span>
                        Toggle between English and Telugu anytime across the AI Tutor
                        and Practice Quiz interfaces.
                      </span>
                    </div>
                  </div>
                  <div className="landing-bilingual-item">
                    <Volume2 size={18} aria-hidden="true" />
                    <div>
                      <strong>Manual Audio Controls (No Autoplay)</strong>
                      <span>
                        Use Play, Pause, Resume, and Stop buttons on every AI answer via
                        the browser&apos;s SpeechSynthesis API.
                      </span>
                    </div>
                  </div>
                  <div className="landing-bilingual-item">
                    <BookOpenCheck size={18} aria-hidden="true" />
                    <div>
                      <strong>Honest Citations &amp; Local Progress</strong>
                      <span>
                        Grounded responses distinguish textbook excerpts from general
                        knowledge, while quiz progress stays saved in your browser.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="landing-showcase-card">
                <div className="glass-card-head">
                  <span className="glass-card-title">Bilingual Output Example</span>
                  <span className="glass-card-tag">
                    EN + <span lang="te">తెలుగు</span>
                  </span>
                </div>

                <div className="landing-lang-sample">
                  <div className="landing-lang-label">English · Beginner</div>
                  <p style={{ fontSize: '0.88rem', color: '#e2e8f0' }}>
                    Ohm&apos;s Law states that current (I) flowing through a conductor is
                    directly proportional to voltage (V) at constant temperature: V = I
                    × R.
                  </p>
                </div>

                <div className="landing-lang-sample">
                  <div className="landing-lang-label">
                    <span lang="te">తెలుగు</span> (Telugu) · Beginner
                  </div>
                  <p
                    lang="te"
                    style={{ fontSize: '0.9rem', color: '#e2e8f0', lineHeight: 1.65 }}
                  >
                    ఓమ్స్ లా (Ohm&apos;s Law) ప్రకారం, స్థిర ఉష్ణోగ్రత వద్ద ఒక వాహకంలో ప్రవహించే
                    విద్యుత్ ప్రవాహం (Current) ఆ వలయంలోని వోల్టేజ్ (Voltage) కు
                    అనులోమానుపాతంలో ఉంటుంది: V = I × R.
                  </p>
                </div>

                <div
                  style={{
                    marginTop: 18,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--landing-text-muted)' }}>
                    Ready to switch into the light learning workspace?
                  </span>
                  <button
                    type="button"
                    className="landing-btn landing-btn-primary"
                    onClick={() => handleOpenSection('ai-tutor')}
                  >
                    <span>Try AI Tutor</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="landing-cta-banner" style={{ marginTop: 72 }}>
              <div>
                <h2>Ready to study smarter with your own notes &amp; textbooks?</h2>
                <p>
                  Enter the VIDYA BRIDGE learning workspace to upload a PDF, generate
                  customizable quizzes, and track weak topics.
                </p>
              </div>
              <button
                type="button"
                className="landing-btn landing-btn-primary landing-btn-lg"
                onClick={() => handleOpenSection('dashboard')}
              >
                <span>Start Learning</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="landing-brand-mark" style={{ width: 34, height: 34 }} aria-hidden="true">
              <GraduationCap size={18} />
            </span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#ffffff' }}>
                VIDYA BRIDGE
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--landing-text-muted)' }}>
                Learn Without Language Barriers.
              </div>
            </div>
          </div>

          <div className="landing-footer-links">
            <button
              type="button"
              className="landing-footer-link"
              onClick={() => handleOpenSection('dashboard')}
            >
              Workspace Dashboard
            </button>
            <button
              type="button"
              className="landing-footer-link"
              onClick={() => handleOpenSection('study-material')}
            >
              Upload PDF
            </button>
            <button
              type="button"
              className="landing-footer-link"
              onClick={() => handleOpenSection('practice-quiz')}
            >
              Practice Quiz
            </button>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="landing-footer-link"
            >
              <span>GitHub Repository</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
