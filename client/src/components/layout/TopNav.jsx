import { Languages, Menu } from 'lucide-react';
import { Badge } from '../ui/Badge';

export function TopNav({ sectionTitle, tutorLanguage, onOpenSidebar, onOpenTutor }) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="menu-toggle-btn"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <div className="topbar-title-group">
          <div className="topbar-kicker">VIDYA BRIDGE · Learn Without Language Barriers.</div>
          <div className="topbar-title">{sectionTitle}</div>
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onOpenTutor}
          aria-label={`Open AI Learning Tutor (currently set to ${tutorLanguage})`}
        >
          <Languages size={16} aria-hidden="true" />
          <span>{tutorLanguage === 'Telugu' ? 'తెలుగు (Telugu)' : 'English'}</span>
        </button>
        <span className="hide-on-mobile">
          <Badge variant="info">Gemini AI Connected</Badge>
        </span>
      </div>
    </header>
  );
}
