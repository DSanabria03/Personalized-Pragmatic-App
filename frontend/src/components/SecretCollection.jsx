import { useEffect, useState } from 'react';
import { api } from '../api';
import KidHeader from './KidHeader';
import { CATEGORIES } from '../data/stories';
import '../styles/Kid.css';

// "My secret messages" (Figma "Child · Secret message collection · New design"): every secret message the child
// found is a card they unlock. Cards still to find show a question mark. Data: GET /api/me/progress (secrets).
const TEXT = {
  en: {
    title: 'My secret messages',
    intro: 'Every time you discover what someone really means, you get a new card for your collection!',
    found: 'of', foundEnd: (n) => `of ${n} found`,
    hiding: (n) => (n === 0 ? 'You found them all. Amazing!' : `${n} secret ${n === 1 ? 'message is' : 'messages are'} still hiding!`),
    all: 'All',
    said: 'They said:', meant: 'They meant:', label: 'The secret message',
    how: { first_try: 'First try', second_try: 'Second try', with_clue: 'With Pip’s clue' },
    newCard: 'NEW!',
    hidingTitle: 'Still hiding…',
    findIn: 'Find it in: Let’s play',
    soon: 'New story coming soon',
    tip: 'Tip from Pip',
    tipText: 'Show your favourite card to a grown-up and tell them the story behind it!',
  },
  it: {
    title: 'I miei messaggi segreti',
    intro: 'Ogni volta che scopri cosa intende davvero qualcuno, ricevi una nuova carta per la tua collezione!',
    found: 'di', foundEnd: (n) => `di ${n} trovati`,
    hiding: (n) => (n === 0 ? 'Li hai trovati tutti. Fantastico!' : `${n} ${n === 1 ? 'messaggio segreto si nasconde' : 'messaggi segreti si nascondono'} ancora!`),
    all: 'Tutti',
    said: 'Hanno detto:', meant: 'Volevano dire:', label: 'Il messaggio segreto',
    how: { first_try: 'Al primo colpo', second_try: 'Al secondo tentativo', with_clue: 'Con l’indizio di Pip' },
    newCard: 'NUOVO!',
    hidingTitle: 'Ancora nascosto…',
    findIn: 'Trovalo in: Giochiamo',
    soon: 'Nuova storia in arrivo',
    tip: 'Consiglio di Pip',
    tipText: 'Mostra la tua carta preferita a un adulto e raccontagli la storia che c’è dietro!',
  },
};

const STARS = { first_try: 3, second_try: 2, with_clue: 1 };
const NEW_MS = 1000 * 60 * 60 * 24; // found in the last day = "NEW!"

export default function SecretCollection({ settings, onNavigate }) {
  const lang = settings.language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    window.scrollTo(0, 0);
    api(`/api/me/progress?language=${lang}`).then(setProgress).catch((e) => setError(e.message));
  }, [lang]);

  const secrets = progress ? progress.secrets || [] : [];
  const playable = progress ? progress.secrets_total || {} : {};
  // How many cards each kind has: the planned number, or more if more stories already exist.
  const slots = CATEGORIES.map((c) => {
    const found = secrets.filter((s) => s.category === c.id);
    const exist = playable[c.id] || 0; // the backend sends how many scenes of this kind exist (a number)
    const total = Math.max(c.planned, exist, found.length);
    return { ...c, found, total, exist };
  });
  const total = slots.reduce((n, c) => n + c.total, 0);
  const shown = slots.filter((c) => filter === 'all' || c.id === filter);

  const cards = [];
  shown.forEach((c) => {
    c.found.forEach((s) => cards.push({ type: 'found', c, s }));
    for (let i = c.found.length; i < c.total; i += 1) {
      cards.push({ type: 'hidden', c, playable: i < c.exist });
    }
  });
  cards.sort((a, b) => (a.type === b.type ? 0 : a.type === 'found' ? -1 : 1));

  return (
    <div className="kid kid-collection">
      <KidHeader onNavigate={onNavigate} language={lang} />
      <main className="kid-main">
        <div className="coll-head">
          <div>
            <h1 className="kid-h1">{t.title}</h1>
            <p className="kid-lead">{t.intro}</p>
          </div>
          <div className="coll-count">
            <img className="kid-decor" src="/resources/home/circle.svg" alt="" />
            <div className="kid-card">
              <p><b>{secrets.length}</b> {t.foundEnd(total)}</p>
              <div className="kid-bar kid-bar-pink"><i style={{ width: `${total ? (secrets.length / total) * 100 : 0}%` }} /></div>
              <span className="kid-muted">{t.hiding(total - secrets.length)}</span>
            </div>
          </div>
        </div>

        {error && <p className="kid-error">{error}</p>}

        <div className="coll-filters" role="tablist">
          <button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'is-on' : ''}
            onClick={() => setFilter('all')}>
            {t.all} <span>{secrets.length}/{total}</span>
          </button>
          {slots.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={filter === c.id}
              className={filter === c.id ? 'is-on' : ''} onClick={() => setFilter(c.id)}>
              {c.name[lang]} <span>{c.found.length}/{c.total}</span>
            </button>
          ))}
        </div>

        <div className="coll-grid">
          {cards.map((card, i) => (card.type === 'found' ? (
            <article key={`f-${card.s.story_id}-${card.s.scene_id}`} className="coll-card">
              <div className="coll-card-top">
                <span className="coll-quote" aria-hidden="true">“</span>
                {Date.now() - Date.parse(`${card.s.found_at.replace(' ', 'T')}Z`) < NEW_MS && <em className="coll-new">{t.newCard}</em>}
                <span className="coll-stars" aria-label={t.how[card.s.how]}>{'★'.repeat(STARS[card.s.how] || 1)}</span>
              </div>
              <div className="coll-card-body">
                <span className="kid-tag">{card.c.name[lang]}</span>
                <p className="kid-muted">{t.said} “{card.s.quote}”</p>
                <b>{t.meant} {card.s.meaning}</b>
                <div className="coll-card-foot">
                  <span>{t.label}</span>
                  <em>{t.how[card.s.how]}</em>
                </div>
              </div>
            </article>
          ) : (
            <article key={`h-${card.c.id}-${i}`} className={`coll-card coll-hidden coll-tone-${card.c.tone}`}>
              <span className="coll-q" aria-hidden="true">?</span>
              <span className="kid-tag">{card.c.name[lang]}</span>
              <b>{t.hidingTitle}</b>
              <span className="kid-muted">{card.playable ? t.findIn : t.soon}</span>
            </article>
          )))}
        </div>

        <p className="coll-tip"><b>{t.tip}</b> {t.tipText}</p>
      </main>
    </div>
  );
}
