import { useEffect, useRef } from 'react';
import KidHeader from './KidHeader';
import { GRID, STORIES, TITLE_BOX } from '../data/stories';
import '../styles/Kid.css';

// "Let's play" (Figma "MacBook Pro 14" - 42" and the animated prototype of the page): every story is a coloured
// tile with a drawing. The tiles keep the places of the design (percentages of the grid), so the page looks the
// same on every screen width; on a phone they are one below the other.
// Animation: the tiles come in one after the other and stay grey and pale until the mouse (or the keyboard)
// is on one: then it gets its colours and the drawing grows a little. Without a mouse (touch screens) the tile
// in the middle of the screen is the coloured one. Only "The closed door" can be played for now: the other
// tiles say "Coming soon" instead of the arrow.
const TEXT = {
  en: { title: ["Let's", 'play'], soon: 'Coming soon', open: 'Open the story', footer: 'Take your time. Every little try counts.' },
  it: { title: ['Giochiamo', 'insieme'], soon: 'In arrivo', open: 'Apri la storia', footer: 'Prenditi il tuo tempo. Ogni piccolo tentativo conta.' },
};

const place = ([left, top, width, height]) => ({
  left: `${(left / GRID.width) * 100}%`,
  top: `${(top / GRID.height) * 100}%`,
  width: `${(width / GRID.width) * 100}%`,
  height: `${(height / GRID.height) * 100}%`,
});

// The drawing inside its tile: the whole tile, or [top, height] of the design.
const artPlace = (story) => {
  if (!story.art) return undefined;
  const tileHeight = story.box[3];
  return { top: `${(story.art[0] / tileHeight) * 100}%`, height: `${(story.art[1] / tileHeight) * 100}%` };
};

// "Let's play" fills its box at the size of the design; longer words ("Giochiamo") get a smaller title.
const titleFit = (lines) => Math.min(1, 5.2 / Math.max(...lines.map((line) => line.length)));

const PINK = '#ff499b';

function Arrow({ color }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke={color === PINK ? PINK : '#3423c7'} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.2 10h11.6M10.8 5l5 5-5 5" />
    </svg>
  );
}

export default function StoryPicker({ language = 'en', onNavigate, onPick }) {
  const lang = language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const grid = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Touch screens: no hover, so the tile in the middle of the screen gets its colours.
  useEffect(() => {
    if (!window.matchMedia('(hover: none)').matches || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.classList.toggle('is-on', entry.isIntersecting)),
      { rootMargin: '-42% 0px -42% 0px' },
    );
    grid.current.querySelectorAll('.picker-tile').forEach((tile) => observer.observe(tile));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="kid kid-picker">
      <KidHeader onNavigate={onNavigate} language={lang} showPlay={false} />
      <main className="kid-main">
        <div ref={grid} className="picker-grid" style={{ aspectRatio: `${GRID.width} / ${GRID.height}` }}>
          <h1 className="picker-title" style={{ ...place(TITLE_BOX), '--fit': titleFit(t.title) }}>
            <span>{t.title[0]}</span>
            <span>{t.title[1]}</span>
          </h1>
          {STORIES.map((story, i) => {
            const label = story.ready ? `${story.title[lang]}. ${t.open}` : t.soon;
            return (
              <button
                key={story.tile}
                type="button"
                className={`picker-tile${story.ready ? ' is-ready' : ' is-soon'}`}
                style={{ ...place(story.box), background: story.color, '--i': i + 1 }}
                aria-label={label}
                title={story.ready ? story.title[lang] : t.soon}
                aria-disabled={!story.ready}
                onClick={() => story.ready && onPick(story.id)}
              >
                <img src={`/resources/play/${story.tile}.png`} alt="" style={artPlace(story)} />
                {story.ready ? (
                  <span className="picker-go"><Arrow color={story.color} /></span>
                ) : (
                  <span className="picker-soon">{t.soon}</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="kid-footer-note">{t.footer}</p>
      </main>
    </div>
  );
}
