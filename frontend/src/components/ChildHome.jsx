import { useEffect, useState } from 'react';
import { api } from '../api';
import ExplorersIllustration from './ExplorersIllustration';
import KidHeader from './KidHeader';
import { CATEGORIES, PLAYABLE } from '../data/stories';
import '../styles/Home.css';
import '../styles/Kid.css';

// The child's start page after logging in (Figma "Child · Home with progress · New design"):
// greeting with the explorers, today's adventure, this week, a quick journal, the secret messages found,
// level and badges, and little games to play at home. Everything comes from what the child really did
// (GET /api/me/progress); the journal is kept in this browser only.
const TEXT = {
  en: {
    hi: (n) => `HI, ${n.toUpperCase()} !`,
    adventure: "TODAY'S ADVENTURE",
    explore: "Let's explore",
    week: 'YOUR WEEK',
    days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
    streak: (n) => (n === 1 ? '1 day of growing' : `${n} days of growing`),
    today: 'today',
    played: (n) => (n === 0 ? 'Play today to start your week. Little steps, big things!'
      : `You played on ${n} ${n === 1 ? 'day' : 'days'} this week. Little steps, big things!`),
    journal: 'Quick journal',
    journalSub: 'A small moment, just for you.',
    journals: [
      { id: 'reflect', title: 'Pause & reflect', q: 'What made you smile today?', link: 'My feelings' },
      { id: 'intention', title: 'Set an intention', q: 'What would you like to try?', link: 'My goals' },
      { id: 'thanks', title: 'A little thank-you', q: 'Who helped you today?', link: 'My people' },
    ],
    write: 'Write it here…',
    save: 'Save',
    cancel: 'Close',
    lastWrote: 'LAST TIME YOU WROTE',
    nothingYet: 'Nothing yet. Pick a card above and write a few words!',
    secrets: 'Secret messages you found',
    secretsSub: 'Every story hides a secret message. Here are the ones you discovered.',
    noSecrets: 'No secret messages yet. Play a story to find your first one!',
    how: { first_try: 'First try', second_try: 'Second try', with_clue: 'With Pip’s clue' },
    collection: 'See my whole collection',
    badges: 'My badges',
    growing: "LOOK HOW YOU'RE GROWING",
    level: (n) => `Level ${n}`,
    toNext: (n) => `${n} XP to your next level`,
    done: 'Done!',
    of: (a, b) => `${a} of ${b}`,
    home: 'Play it at home',
    homeSub: '5 minutes together · no materials needed',
    homeCards: [
      { kicker: 'WITH A GROWN-UP', title: 'Beyond the words', text: 'At dinner, one person says "my soup is cold." Can you guess what they really need? Take turns being the customer and the waiter!', button: "Let's play!" },
      { kicker: 'ON YOUR OWN', title: 'Pretend story', text: 'You are Pip at the restaurant. Someone says something, but what do they mean? Make up the story and find the secret message!', button: 'Start pretending' },
      { kicker: 'KEEP NOTICING TOGETHER', title: 'Look & wonder', text: 'Today, spot a moment when someone says one thing but might mean something else. What was said? What could they mean?', button: 'Small steps, not scores: celebrate curiosity!' },
    ],
    tried: 'We tried it ✓',
    footer: ['Take your time. Every little try counts.', 'Little steps, big things.'],
  },
  it: {
    hi: (n) => `CIAO, ${n.toUpperCase()} !`,
    adventure: "L'AVVENTURA DI OGGI",
    explore: 'Esploriamo',
    week: 'LA TUA SETTIMANA',
    days: ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'],
    streak: (n) => (n === 1 ? '1 giorno di crescita' : `${n} giorni di crescita`),
    today: 'oggi',
    played: (n) => (n === 0 ? 'Gioca oggi per iniziare la settimana. Piccoli passi, grandi cose!'
      : `Hai giocato ${n} ${n === 1 ? 'giorno' : 'giorni'} questa settimana. Piccoli passi, grandi cose!`),
    journal: 'Diario veloce',
    journalSub: 'Un piccolo momento, solo per te.',
    journals: [
      { id: 'reflect', title: 'Pausa e pensa', q: 'Cosa ti ha fatto sorridere oggi?', link: 'Le mie emozioni' },
      { id: 'intention', title: 'Un proposito', q: 'Cosa ti piacerebbe provare?', link: 'I miei obiettivi' },
      { id: 'thanks', title: 'Un piccolo grazie', q: 'Chi ti ha aiutato oggi?', link: 'Le mie persone' },
    ],
    write: 'Scrivilo qui…',
    save: 'Salva',
    cancel: 'Chiudi',
    lastWrote: "L'ULTIMA VOLTA HAI SCRITTO",
    nothingYet: 'Ancora niente. Scegli una carta qui sopra e scrivi qualche parola!',
    secrets: 'Messaggi segreti che hai trovato',
    secretsSub: 'Ogni storia nasconde un messaggio segreto. Ecco quelli che hai scoperto.',
    noSecrets: 'Ancora nessun messaggio segreto. Gioca una storia per trovare il primo!',
    how: { first_try: 'Al primo colpo', second_try: 'Al secondo tentativo', with_clue: 'Con l’indizio di Pip' },
    collection: 'Vedi tutta la collezione',
    badges: 'I miei traguardi',
    growing: 'GUARDA COME STAI CRESCENDO',
    level: (n) => `Livello ${n}`,
    toNext: (n) => `${n} XP al prossimo livello`,
    done: 'Fatto!',
    of: (a, b) => `${a} di ${b}`,
    home: 'Gioca a casa',
    homeSub: '5 minuti insieme · senza materiali',
    homeCards: [
      { kicker: 'CON UN ADULTO', title: 'Oltre le parole', text: 'A cena, qualcuno dice "la mia zuppa è fredda". Indovini di cosa ha bisogno davvero? Fate a turno il cliente e il cameriere!', button: 'Giochiamo!' },
      { kicker: 'DA SOLO', title: 'Storia per finta', text: 'Sei Pip al ristorante. Qualcuno dice una cosa, ma cosa vuole dire? Inventa la storia e trova il messaggio segreto!', button: 'Inizia a fingere' },
      { kicker: 'CONTINUATE A OSSERVARE', title: 'Guarda e chiediti', text: 'Oggi trova un momento in cui qualcuno dice una cosa ma forse ne intende un’altra. Cosa ha detto? Cosa voleva dire?', button: 'Piccoli passi, non punteggi: festeggia la curiosità!' },
    ],
    tried: 'Fatto insieme ✓',
    footer: ['Prenditi il tuo tempo. Ogni piccolo tentativo conta.', 'Piccoli passi, grandi cose.'],
  },
};

const JOURNAL_KEY = 'pip-journal';
const HOME_GAMES_KEY = 'pip-home-games';
const read = (key, empty) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || empty;
  } catch {
    return empty;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
};

const DOT = { primary: '#3423c7', pink: '#ff6498', mid: '#766cff' };
const dotFor = (category) => DOT[(CATEGORIES.find((c) => c.id === category) || {}).tone] || DOT.mid;

export default function ChildHome({ session, settings, onNavigate, onExplore }) {
  const lang = settings.language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const story = PLAYABLE[0];
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [journal, setJournal] = useState(() => read(JOURNAL_KEY, []));
  const [writing, setWriting] = useState(null);
  const [draft, setDraft] = useState('');
  const [games, setGames] = useState(() => read(HOME_GAMES_KEY, {}));
  const childName = session.nickname || session.name || '';

  useEffect(() => {
    window.scrollTo(0, 0);
    api(`/api/me/progress?language=${lang}`)
      .then(setProgress)
      .catch((e) => setError(e.message));
  }, [lang]);

  const saveJournal = () => {
    const card = t.journals.find((j) => j.id === writing);
    if (draft.trim() && card) {
      const next = [{ id: writing, title: card.title, text: draft.trim(), at: Date.now() }, ...journal].slice(0, 30);
      setJournal(next);
      write(JOURNAL_KEY, next);
    }
    setWriting(null);
    setDraft('');
  };

  const toggleGame = (i) => {
    const next = { ...games, [i]: !games[i] };
    setGames(next);
    write(HOME_GAMES_KEY, next);
  };

  const week = progress ? progress.week : [];
  const playedDays = week.filter((d) => d.active).length;
  const secrets = progress ? progress.secrets || [] : [];
  const last = journal[0];

  return (
    <div className="kid kid-home">
      <KidHeader onNavigate={onNavigate} language={lang} active="mypip" />

      <section className="kidhome-hero" aria-label={t.hi(childName)}>
        <img className="kidhome-circle kid-decor" src="/resources/home/circle.svg" alt="" />
        <div className="kidhome-dots kid-decor" aria-hidden="true" />
        <h1 className="kidhome-title">{t.hi(childName)}</h1>
        <ExplorersIllustration />
      </section>

      <main className="kid-main kidhome-main">
        {error && <p className="kid-error">{error}</p>}

        <div className="kidhome-row">
          <section className="kid-card kidhome-adventure">
            <img className="kidhome-stripes kid-decor" src="/resources/home/adventure-stripes.png" alt="" />
            <span className="kid-kicker">{t.adventure}</span>
            <h2>{story.title[lang]}</h2>
            <p>{story.text[lang]}</p>
            <button type="button" className="kid-button" onClick={() => onExplore(story.id)}>
              {t.explore} <span aria-hidden="true">→</span>
            </button>
          </section>

          <section className="kid-card kidhome-week">
            <div className="kidhome-week-top">
              <span className="kid-kicker">{t.week}</span>
              <span className="kid-chip">{t.streak(progress ? progress.streak_days : 0)}</span>
            </div>
            <div className="kidhome-days">
              {t.days.map((name, i) => {
                const d = week[i];
                const cls = d && d.today ? 'is-today' : d && d.active ? 'is-active' : '';
                return (
                  <div key={name} className={`kidhome-day ${cls}`}>
                    <span>{name}</span>
                    <b>{d ? d.day : ''}</b>
                    <i>{d && d.today ? t.today : d && d.active ? '✓' : ' '}</i>
                  </div>
                );
              })}
            </div>
            <p className="kid-muted">{t.played(playedDays)}</p>
          </section>
        </div>

        <div className="kidhome-row">
          <div className="kidhome-col-wide">
            <h2 className="kid-h2">{t.journal}</h2>
            <p className="kid-muted">{t.journalSub}</p>
            <div className="kidhome-journal">
              {t.journals.map((j, i) => (
                <button key={j.id} type="button" className={`kidhome-jcard kidhome-jcard-${i}`}
                  onClick={() => { setWriting(j.id); setDraft(''); }}>
                  <b>{j.title}</b>
                  <span>{j.q}</span>
                  <em><span>{j.link}</span><span aria-hidden="true">→</span></em>
                </button>
              ))}
            </div>
            {writing && (
              <div className="kid-card kidhome-write">
                <label htmlFor="journal-text">{t.journals.find((j) => j.id === writing).q}</label>
                <textarea id="journal-text" value={draft} placeholder={t.write} maxLength={200} autoFocus
                  onChange={(e) => setDraft(e.target.value)} />
                <div className="kid-actions">
                  <button type="button" className="kid-button-outline" onClick={() => setWriting(null)}>{t.cancel}</button>
                  <button type="button" className="kid-button" onClick={saveJournal}>{t.save}</button>
                </div>
              </div>
            )}
            <div className="kid-card kidhome-last">
              <span className="kid-kicker kid-kicker-muted">{t.lastWrote}</span>
              <p>{last ? `"${last.text}"  · ${last.title}` : t.nothingYet}</p>
            </div>

            <section className="kid-card kidhome-secrets">
              <h3 className="kid-h3">{t.secrets}</h3>
              <p className="kid-muted">{secrets.length ? t.secretsSub : t.noSecrets}</p>
              {secrets.slice(0, 3).map((s) => (
                <div key={`${s.story_id}-${s.scene_id}`} className="kidhome-secret">
                  <i style={{ background: dotFor(s.category) }} aria-hidden="true" />
                  <div>
                    <span>“{s.quote}”</span>
                    <b>→ {s.meaning}</b>
                  </div>
                  <em className={`kidhome-how kidhome-how-${s.how}`}>{t.how[s.how]}</em>
                </div>
              ))}
              <button type="button" className="kid-link" onClick={() => onNavigate('go_collection')}>
                {t.collection} <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>

          <div className="kidhome-col-narrow">
            <h2 className="kid-h2">{t.badges}</h2>
            {progress && (
              <>
                <section className="kid-card kidhome-level">
                  <span className="kid-kicker kid-kicker-muted">{t.growing}</span>
                  <div className="kidhome-level-top">
                    <b>{t.level(progress.level)}</b>
                    <span>{progress.xp_in_level} / {progress.xp_per_level} XP</span>
                  </div>
                  <div className="kid-bar"><i style={{ width: `${(progress.xp_in_level / progress.xp_per_level) * 100}%` }} /></div>
                  <span className="kid-muted">{t.toNext(progress.xp_per_level - progress.xp_in_level)}</span>
                </section>
                {progress.badges.map((b, i) => (
                  <section key={b.id} className={`kidhome-badge${b.earned ? ' is-earned' : ''}`}>
                    <span className={`kidhome-badge-icon kidhome-badge-${i}`}>{b.earned && i === 0 ? '✓' : String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <b>{b.title}</b>
                      <span>{b.description}</span>
                      <div className="kidhome-badge-bar">
                        <div className="kid-bar kid-bar-thin"><i style={{ width: `${Math.max((b.progress / b.target) * 100, 0.5)}%` }} /></div>
                        <em>{b.earned ? t.done : t.of(b.progress, b.target)}</em>
                      </div>
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
        </div>

        <section>
          <h2 className="kid-h2">{t.home}</h2>
          <p className="kid-muted">{t.homeSub}</p>
          <div className="kidhome-games">
            {t.homeCards.map((c, i) => (
              <div key={c.title} className={`kid-card kidhome-game kidhome-game-${i}`}>
                <span className="kid-kicker">{c.kicker}</span>
                <b>{c.title}</b>
                <p>{c.text}</p>
                {i < 2 ? (
                  <button type="button" className={i === 0 ? 'kid-button' : 'kid-button kid-button-dark'} onClick={() => toggleGame(i)}>
                    {games[i] ? t.tried : c.button}
                  </button>
                ) : (
                  <span className="kid-button kid-button-mid">{c.button}</span>
                )}
              </div>
            ))}
          </div>
        </section>

        <div className="kid-footer-row">
          <span>{t.footer[0]}</span>
          <span>{t.footer[1]}</span>
        </div>
      </main>
    </div>
  );
}
