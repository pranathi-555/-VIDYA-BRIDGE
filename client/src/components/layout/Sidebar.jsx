import {
  BarChart3,
  BookOpen,
  FileUp,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  MessageSquareText,
  X,
} from 'lucide-react';
import { NAV_ITEMS } from '../../data/mockData';

const ICON_MAP = {
  dashboard: LayoutDashboard,
  'study-material': FileUp,
  'ai-tutor': MessageSquareText,
  'practice-quiz': HelpCircle,
  'learning-progress': BarChart3,
};

export function Sidebar({ activeSection, onSelectSection, isOpen, onClose }) {
  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`sidebar ${isOpen ? 'open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <GraduationCap size={22} />
            </div>
            <div>
              <div className="brand-title">VIDYA BRIDGE</div>
              <div className="brand-tagline">Learn Without Language Barriers.</div>
            </div>
          </div>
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
          <div className="sidebar-nav-label">Workspace</div>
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
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-stage-note">
            <strong>Stage 4 · AI Quiz Active</strong>
            PDF extraction, Gemini AI Tutor, and PDF-grounded Practice Quizzes are
            active.
          </div>
        </div>
      </aside>
    </>
  );
}
