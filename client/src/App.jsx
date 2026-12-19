import { useRef, useState } from 'react';
import { LandingPage } from './components/landing/LandingPage';
import { Sidebar } from './components/layout/Sidebar';
import { TopNav } from './components/layout/TopNav';
import { AiTutorSection } from './components/sections/AiTutorSection';
import { DashboardSection } from './components/sections/DashboardSection';
import { LearningProgressSection } from './components/sections/LearningProgressSection';
import { PracticeQuizSection } from './components/sections/PracticeQuizSection';
import { StudyMaterialSection } from './components/sections/StudyMaterialSection';
import { NAV_ITEMS } from './data/mockData';
import { extractPdfDocument } from './services/pdfService';
import {
  clearLearningProgress,
  computeProgressSummary,
  loadLearningProgress,
  recordQuizAttempt,
} from './services/progressService';
import { indexDocumentInBatches } from './services/tutorService';

const INITIAL_EXTRACTION_STATE = {
  status: 'idle',
  fileName: '',
  error: '',
  progress: null,
};

export default function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [studyDocument, setStudyDocument] = useState(null);
  const [documentIndex, setDocumentIndex] = useState(null);
  const [indexError, setIndexError] = useState('');
  const [extractionState, setExtractionState] = useState(INITIAL_EXTRACTION_STATE);
  const [tutorLanguage, setTutorLanguage] = useState('English');
  const [tutorDifficulty, setTutorDifficulty] = useState('Beginner');
  const [tutorMessages, setTutorMessages] = useState([]);
  const [tutorInput, setTutorInput] = useState('');
  const [quizLanguage, setQuizLanguage] = useState('English');
  const [quizDifficulty, setQuizDifficulty] = useState('Mixed');
  const [quizQuestionType, setQuizQuestionType] = useState('Multiple Choice');
  const [quizQuestionCount, setQuizQuestionCount] = useState(5);
  const [quizSession, setQuizSession] = useState(null);
  const [learningProgress, setLearningProgress] = useState(() =>
    loadLearningProgress()
  );

  const processingAbortRef = useRef(null);
  const menuToggleRef = useRef(null);
  const progressSummary = computeProgressSummary(learningProgress);

  const activeNavItem =
    NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];

  const handleLaunchTutorPreset = (language, difficulty) => {
    setTutorLanguage(language);
    setTutorDifficulty(difficulty);
    setShowLanding(false);
    setActiveSection('ai-tutor');
  };

  const handleEnterWorkspace = (sectionId = 'dashboard') => {
    setActiveSection(sectionId);
    setShowLanding(false);
    setSidebarOpen(false);
  };

  const handleReturnHome = () => {
    setShowLanding(true);
    setSidebarOpen(false);
  };

  const runIndexing = async (extractedDoc, signal) => {
    setIndexError('');
    try {
      const summary = await indexDocumentInBatches({
        document: extractedDoc,
        signal,
        onProgress: (progress) => {
          setExtractionState((prev) => ({
            ...prev,
            progress,
          }));
        },
      });
      setDocumentIndex(summary);
      return summary;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to index extracted document chunks on the backend.';
      setIndexError(message);
      setDocumentIndex(null);
      return null;
    }
  };

  const handleProcessPdf = async (file) => {
    if (processingAbortRef.current) {
      processingAbortRef.current.abort();
    }
    const controller = new AbortController();
    processingAbortRef.current = controller;

    setIndexError('');
    setDocumentIndex(null);
    setExtractionState({
      status: 'extracting',
      fileName: file.name,
      error: '',
      progress: {
        phase: 'reading',
        currentPage: 0,
        totalPages: 0,
        percent: 2,
        message: 'Preparing PDF...',
      },
    });

    try {
      const extracted = await extractPdfDocument(
        file,
        (progress) => {
          setExtractionState((prev) => ({
            ...prev,
            progress,
          }));
        },
        controller.signal
      );

      setStudyDocument(extracted);
      setQuizSession(null);

      if (extracted.hasSelectableText && extracted.chunks.length > 0) {
        await runIndexing(extracted, controller.signal);
      }

      setExtractionState({
        status: 'success',
        fileName: extracted.fileName,
        error: '',
        progress: null,
      });
    } catch (error) {
      setExtractionState({
        status: 'error',
        fileName: file.name,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to extract text from the selected PDF.',
        progress: null,
      });
    } finally {
      processingAbortRef.current = null;
    }
  };

  const handleCancelProcessing = () => {
    if (processingAbortRef.current) {
      processingAbortRef.current.abort();
    }
  };

  const handleRetryIndex = async () => {
    if (!studyDocument || !studyDocument.hasSelectableText) return;
    const controller = new AbortController();
    processingAbortRef.current = controller;

    setExtractionState({
      status: 'extracting',
      fileName: studyDocument.fileName,
      error: '',
      progress: {
        phase: 'indexing',
        currentPage: studyDocument.totalPages,
        totalPages: studyDocument.totalPages,
        percent: 94,
        message: 'Indexing document chunks...',
      },
    });

    await runIndexing(studyDocument, controller.signal);
    processingAbortRef.current = null;
    setExtractionState({
      status: 'success',
      fileName: studyDocument.fileName,
      error: '',
      progress: null,
    });
  };

  const handleClearDocument = () => {
    if (processingAbortRef.current) {
      processingAbortRef.current.abort();
      processingAbortRef.current = null;
    }
    setStudyDocument(null);
    setDocumentIndex(null);
    setIndexError('');
    setQuizSession(null);
    setExtractionState(INITIAL_EXTRACTION_STATE);
  };

  const handleQuizCompleted = (completedSession) => {
    setLearningProgress((prev) =>
      recordQuizAttempt(prev, completedSession, studyDocument)
    );
  };

  const handleResetProgress = () => {
    setLearningProgress(clearLearningProgress());
  };

  const handleReviseTopicInTutor = (topic, pages = []) => {
    const pageHint =
      Array.isArray(pages) && pages.length > 0
        ? ` (referring to ${pages.length === 1 ? 'Page' : 'Pages'} ${pages.join(', ')})`
        : '';
    setTutorInput(
      `Help me revise "${topic}"${pageHint}. Explain the core concepts simply with an example.`
    );
    setActiveSection('ai-tutor');
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'study-material':
        return (
          <StudyMaterialSection
            studyDocument={studyDocument}
            documentIndex={documentIndex}
            indexError={indexError}
            extractionState={extractionState}
            onProcessPdf={handleProcessPdf}
            onCancelProcessing={handleCancelProcessing}
            onRetryIndex={handleRetryIndex}
            onClearDocument={handleClearDocument}
          />
        );
      case 'ai-tutor':
        return (
          <AiTutorSection
            language={tutorLanguage}
            onChangeLanguage={setTutorLanguage}
            difficulty={tutorDifficulty}
            onChangeDifficulty={setTutorDifficulty}
            studyDocument={studyDocument}
            documentIndex={documentIndex}
            onIndexRecovered={setDocumentIndex}
            messages={tutorMessages}
            onMessagesChange={setTutorMessages}
            inputText={tutorInput}
            onChangeInputText={setTutorInput}
          />
        );
      case 'practice-quiz':
        return (
          <PracticeQuizSection
            studyDocument={studyDocument}
            documentIndex={documentIndex}
            onIndexRecovered={setDocumentIndex}
            language={quizLanguage}
            onChangeLanguage={setQuizLanguage}
            difficulty={quizDifficulty}
            onChangeDifficulty={setQuizDifficulty}
            questionType={quizQuestionType}
            onChangeQuestionType={setQuizQuestionType}
            questionCount={quizQuestionCount}
            onChangeQuestionCount={setQuizQuestionCount}
            quizSession={quizSession}
            onQuizSessionChange={setQuizSession}
            onQuizCompleted={handleQuizCompleted}
            onNavigate={setActiveSection}
          />
        );
      case 'learning-progress':
        return (
          <LearningProgressSection
            progressSummary={progressSummary}
            onResetProgress={handleResetProgress}
            onReviseTopic={handleReviseTopicInTutor}
            onNavigate={setActiveSection}
          />
        );
      case 'dashboard':
      default:
        return (
          <DashboardSection
            studyDocument={studyDocument}
            progressSummary={progressSummary}
            onNavigate={setActiveSection}
            onLaunchTutorPreset={handleLaunchTutorPreset}
          />
        );
    }
  };

  if (showLanding) {
    return (
      <LandingPage
        onEnterWorkspace={handleEnterWorkspace}
        studyDocument={studyDocument}
        quizzesAttempted={progressSummary.quizzesAttempted}
      />
    );
  }

  return (
    <div className="app-shell">
      <a href="#workspace-main" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onReturnHome={handleReturnHome}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        triggerRef={menuToggleRef}
      />

      <div className="main-wrapper">
        <TopNav
          sectionTitle={activeNavItem.label}
          tutorLanguage={tutorLanguage}
          isSidebarOpen={sidebarOpen}
          menuToggleRef={menuToggleRef}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenTutor={() => setActiveSection('ai-tutor')}
          onReturnHome={handleReturnHome}
        />

        <main id="workspace-main" tabIndex={-1} className="main-content">
          {renderSection()}
        </main>
      </div>
    </div>
  );
}
