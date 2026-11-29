import { useText } from '../utils/i18n';
import '../styles/PageHeader.css';

const TEXT = {
  en: { home: 'Home', nav: 'Main navigation', about: 'About', settings: 'Settings', help: 'Help' },
  it: { home: 'Home', nav: 'Navigazione principale', about: 'Chi siamo', settings: 'Impostazioni', help: 'Aiuto' },
};

// Header of the redesigned pages. Each page sets --h (the size of one Figma pixel) in its own CSS.
// "children" is what goes on the right side (on Home: My Pip and Log-in).
// "About" and "Help" are in the design but have no screen yet, so they are plain text for now.
export default function PageHeader({ onNavigate, children }) {
  const t = useText(TEXT);
  return (
    <header className="page-header">
      <button type="button" className="page-logo" aria-label={t.home} onClick={() => onNavigate('go_home')}>
        <img src="/resources/home/logo.png" alt="" />
      </button>
      <nav className="page-nav" aria-label={t.nav}>
        <span className="page-link">{t.about}</span>
        <button type="button" className="page-link" onClick={() => onNavigate('go_settings')}>{t.settings}</button>
        <span className="page-link">{t.help}</span>
      </nav>
      {children}
    </header>
  );
}
