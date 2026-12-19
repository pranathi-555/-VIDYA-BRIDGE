import { useRef } from 'react';
import {
  BarChart3,
  BookOpen,
  FileUp,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutDashboard,
  MessageSquareText,
  X,
} from 'lucide-react';
import { NAV_ITEMS } from '../../data/mockData';
import { useMobileDrawerA11y } from '../../hooks/useMobileDrawerA11y';

const ICON_MAP = {
  dashboard: LayoutDashboard,
  'study-material': FileUp,
  'ai-tutor': MessageSquareText,
  'practice-quiz': HelpCircle,
  'learning-progress': BarChart3,
};

export function Sidebar({
  activeSection,
  onSelectSection,
  onReturnHome,
  isOpen,
  onClose,
  triggerRef,
}) {
  const sidebarRef = useRef(null);
  const { isMobile } = useMobileDrawerA11y({
    isOpen,
    onClose,
    drawerRef: sidebarRef,
    triggerRef,
  });

  const isHiddenMobile = isMobile && !isOpen;

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={sidebarRef}
        id="workspace-sidebar"
        className={`sidebar ${isOpen ? 'open' : ''}`}
        aria-label="Primary navigation"
        aria-hidden={isHiddenMobile ? 'true' : undefined}
        inert={isHiddenMobile}
      >
        <div className="sidebar-header">
          <button
            type="button"
            className="brand"
            onClick={onReturnHome}
            title="Return to VIDYA BRIDGE Home"
          >
            <div className="brand-mark" aria-hidden="true">
              <GraduationCap size={21} />
            </div>
            <div>
              <div className="brand-title">VIDYA BRIDGE</div>
              <div className="brand-tagline">Learn Without Language Barriers.</div>
            </div>
          </button>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace sections">
          <div className="sidebar-nav-label">Learning Workspace</div>
          {NAV_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.id] || BookOpen;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectSection(item.id);
                  onClose();
                }}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {onReturnHome ? (
            <>
              <div className="sidebar-divider" />
              <button
                type="button"
                className="nav-item"
                onClick={onReturnHome}
              >
                <Home size={18} aria-hidden="true" />
                <span>Landing Home</span>
              </button>
            </>
          ) : null}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-stage-note">
            <strong>Multilingual AI Workspace</strong>
            Batched PDF extraction, hybrid retrieval, Gemini tutoring, TTS, and
            practice quizzes active.
          </div>
        </div>
      </aside>
    </>
  );
}
