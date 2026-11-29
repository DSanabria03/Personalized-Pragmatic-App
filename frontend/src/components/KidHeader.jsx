import PageHeader from './PageHeader';

// Top bar of the child's pages (Figma "Child · … · New design"): logo, About, Settings, Help on the left,
// My Pip and the pink Play button on the right. "active" colours the page the child is on.
const TEXT = {
  en: { myPip: 'My Pip', play: 'Play' },
  it: { myPip: 'Il mio Pip', play: 'Gioca' },
};

export default function KidHeader({ onNavigate, language = 'en', active = null, showPlay = true }) {
  const t = TEXT[language === 'it' ? 'it' : 'en'];
  return (
    <div className={`kid-header${active ? ` kid-header-${active}` : ''}`}>
      <PageHeader onNavigate={onNavigate}>
        <div className="kid-account">
          <button type="button" className="page-link kid-mypip" onClick={() => onNavigate('go_child_home')}>
            {t.myPip}
          </button>
          {showPlay && (
            <button type="button" className="kid-play" onClick={() => onNavigate('go_play')}>
              {t.play}
            </button>
          )}
        </div>
      </PageHeader>
    </div>
  );
}
