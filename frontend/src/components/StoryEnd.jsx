import { useEffect } from 'react';
import KidHeader from './KidHeader';
import '../styles/Kid.css';

// The end of a story, in the new design: Pip's thank-you (written by the LLM at /finish), what the child did,
// new level or badges, and where to go next: the collection, another story, or home.
const TEXT = {
  en: {
    title: 'Great job!',
    found: 'secret messages found', first: 'on the first try', xp: 'XP earned',
    levelUp: (n) => `Level up! You are now level ${n}!`, newBadge: 'New badge!',
    card: 'A new card is waiting in your collection!',
    collection: 'See my secret messages', again: 'Play another story', home: 'Home',
    note: 'Every try helps you learn. Small steps, big things!',
  },
  it: {
    title: 'Bravissimo!',
    found: 'messaggi segreti trovati', first: 'al primo tentativo', xp: 'XP guadagnati',
    levelUp: (n) => `Nuovo livello! Ora sei al livello ${n}!`, newBadge: 'Nuovo traguardo!',
    card: 'Una nuova carta ti aspetta nella tua collezione!',
    collection: 'Vedi i miei messaggi segreti', again: 'Gioca un’altra storia', home: 'Home',
    note: 'Ogni tentativo ti aiuta a imparare. Piccoli passi, grandi cose!',
  },
};

export default function StoryEnd({ result, language = 'en', loggedIn = false, onNavigate }) {
  const lang = language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const summary = result && result.summary;
  const progress = result && result.progress;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="kid kid-end">
      <KidHeader onNavigate={onNavigate} language={lang} />
      <main className="kid-main end-main">
        <img className="end-circle kid-decor" src="/resources/home/circle.svg" alt="" />
        <h1 className="kid-h1">{t.title}</h1>
        {result && result.speech && <p className="end-pip">“{result.speech}” <span>— Pip</span></p>}

        {summary && (
          <div className="end-tiles">
            <div className="end-tile end-tile-0"><b>{summary.solved} / {summary.tables}</b><span>{t.found}</span></div>
            <div className="end-tile end-tile-1"><b>{summary.first_try}</b><span>{t.first}</span></div>
            <div className="end-tile end-tile-2"><b>+{summary.xp_earned}</b><span>{t.xp}</span></div>
          </div>
        )}

        {result && result.level_up && progress && <p className="end-banner">🎉 {t.levelUp(progress.level)}</p>}
        {result && (result.new_badges || []).map((b) => (
          <p key={b.id} className="end-banner end-banner-badge">🏅 {t.newBadge} <b>{b.title}</b></p>
        ))}
        {loggedIn && summary && summary.solved > 0 && <p className="kid-lead">{t.card}</p>}

        <div className="kid-actions end-actions">
          {loggedIn && (
            <button type="button" className="kid-button-outline" onClick={() => onNavigate('go_collection')}>{t.collection}</button>
          )}
          <button type="button" className="kid-button-outline" onClick={() => onNavigate('go_home')}>{t.home}</button>
          <button type="button" className="kid-button" onClick={() => onNavigate('go_play')}>
            {t.again} <span aria-hidden="true">→</span>
          </button>
        </div>
        <p className="kid-footer-note">{t.note}</p>
      </main>
    </div>
  );
}
