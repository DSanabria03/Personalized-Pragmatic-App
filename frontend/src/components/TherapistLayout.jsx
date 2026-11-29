import { useText } from '../utils/i18n';
import '../styles/TherapistLayout.css';

// What the therapist's pages share (Figma "Practice navigation"): the menu on the left and the page on the right.
//   active    which menu item is highlighted: 'dashboard' | 'children' | 'child' | 'activities'
//   children  the page
// "Analytics" opens a child's page (the Figma highlights it there). "Help center" has no screen yet: plain text,
// like "Help" in the header of the other pages.
const NAV = [
  { id: 'dashboard', icon: 'grid', action: 'go_dashboard' },
  { id: 'children', icon: 'people', action: 'go_children' },
  { id: 'child', icon: 'chart', action: 'go_analytics' },
  { id: 'activities', icon: 'book', action: 'go_activities' },
];

const TEXT = {
  en: {
    nav: { dashboard: 'Overview', children: 'Children', child: 'Analytics', activities: 'Activities' },
    workspace: 'WORKSPACE', workspaceLabel: 'Workspace', practice: 'PRACTICE', settings: 'Settings', help: 'Help center',
    reminderTitle: ['Little steps.', 'Big things.'], reminder: ['Every child grows', 'at their own pace.'], logout: 'Log out',
  },
  it: {
    nav: { dashboard: 'Panoramica', children: 'Bambini', child: 'Analisi', activities: 'Attività' },
    workspace: 'AREA DI LAVORO', workspaceLabel: 'Area di lavoro', practice: 'PRATICA', settings: 'Impostazioni', help: 'Assistenza',
    reminderTitle: ['Piccoli passi.', 'Grandi cose.'], reminder: ['Ogni bambino cresce', 'con i suoi tempi.'], logout: 'Esci',
  },
};

const icon = (name) => `/resources/therapist/${name}.svg`;

export default function TherapistLayout({ active, session, onNavigate, onLogout, children }) {
  const t = useText(TEXT);
  return (
    <div className="tl">
      <div className="tl-frame">
        <aside className="tl-side">
          <div className="tl-logo"><img src="/resources/home/logo.png" alt="Pip" /></div>

          <p className="tl-section tl-section-workspace">{t.workspace}</p>
          <nav className="tl-nav" aria-label={t.workspaceLabel}>
            {NAV.map((item) => (
              <button key={item.id} type="button" className={`tl-link tl-link-${item.id}`}
                aria-current={active === item.id ? 'page' : undefined} onClick={() => onNavigate(item.action)}>
                <img src={icon(active === item.id ? `${item.icon}-active` : item.icon)} alt="" />
                {t.nav[item.id]}
              </button>
            ))}
          </nav>

          <p className="tl-section tl-section-practice">{t.practice}</p>
          <button type="button" className="tl-plain tl-settings" onClick={() => onNavigate('go_settings')}>
            <img src={icon('settings')} alt="" />{t.settings}
          </button>
          <span className="tl-plain tl-help"><img src={icon('help')} alt="" />{t.help}</span>

          <div className="tl-reminder">
            <p className="tl-reminder-title">{t.reminderTitle[0]}<br />{t.reminderTitle[1]}</p>
            <p className="tl-reminder-text">{t.reminder[0]}<br />{t.reminder[1]}</p>
          </div>

          <div className="tl-divider" />
          <p className="tl-name" title={session.name}>{session.name}</p>
          <p className="tl-practice" title={session.practice}>{session.practice}</p>
          <button type="button" className="tl-plain tl-logout" onClick={onLogout}>
            <img src={icon('log-out')} alt="" />{t.logout}
          </button>
        </aside>

        <main className="tl-main">{children}</main>
      </div>
    </div>
  );
}
