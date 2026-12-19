import { Home, Languages, Menu, Sparkles } from 'lucide-react';
import { Badge } from '../ui/Badge';

export function TopNav({
  sectionTitle,
  tutorLanguage,
  isSidebarOpen = false,
  menuToggleRef,
  onOpenSidebar,
  onOpenTutor,
  onReturnHome,
}) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          ref={menuToggleRef}
          type="button"
          className="menu-toggle-btn"
          onClick={onOpenSidebar}
          aria-expanded={isSidebarOpen}
          aria-controls="workspace-sidebar"
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <div className="topbar-title-group">
          <div className="topbar-kicker">VIDYA BRIDGE · Learning Workspace</div>
          <div className="topbar-title">{sectionTitle}</div>
        </div>
      </div>

      <div className="topbar-right">
        {onReturnHome ? (
          <button
            type="button"
            className="btn btn-ghost hide-on-mobile"
            style={{ padding: '7px 12px', fontSize: '0.84rem' }}
            onClick={onReturnHome}
            aria-label="Return to Landing Page"
          >
            <Home size={15} aria-hidden="true" />
            <span>Home</span>
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '8px 13px', fontSize: '0.86rem' }}
          onClick={onOpenTutor}
          aria-label={`Open AI Learning Tutor (currently set to ${tutorLanguage})`}
        >
          <Languages size={16} aria-hidden="true" />
          <span>{tutorLanguage === 'Telugu' ? 'తెలుగు (Telugu)' : 'English'}</span>
        </button>
        <span className="hide-on-mobile">
          <Badge variant="violet">
            <Sparkles size={12} aria-hidden="true" />
            <span>Gemini AI Ready</span>
          </Badge>
        </span>
      </div>
    </header>
  );
}
