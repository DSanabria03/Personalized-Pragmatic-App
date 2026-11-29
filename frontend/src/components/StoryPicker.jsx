import { useEffect } from 'react';
import KidHeader from './KidHeader';
import { GRID, STORIES, TITLE_BOX } from '../data/stories';
import '../styles/Kid.css';

// "Let's play" (Figma "MacBook Pro 14" - 42"): every story is a picture. The pictures keep the places of the
// design (percentages of the grid), so the page looks the same on every screen width. On a phone they are
// one below the other. Only "The closed door" can be played for now; the other pictures say "Coming soon".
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

export default function StoryPicker({ language = 'en', onNavigate, onPick }) {
  const lang = language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="kid kid-picker">
      <KidHeader onNavigate={onNavigate} language={lang} showPlay={false} />
      <main className="kid-main">
        <div className="picker-grid" style={{ aspectRatio: `${GRID.width} / ${GRID.height}` }}>
          <h1 className="picker-title" style={place(TITLE_BOX)}>
            <span>{t.title[0]}</span>
            <span>{t.title[1]}</span>
          </h1>
          {STORIES.map((story) => {
            const label = story.ready ? `${story.title[lang]}. ${t.open}` : t.soon;
            return (
              <button
                key={story.tile}
                type="button"
                className={`picker-tile${story.ready ? ' is-ready' : ' is-soon'}`}
                style={{ ...place(story.box), background: story.color }}
                aria-label={label}
                title={story.ready ? story.title[lang] : t.soon}
                disabled={!story.ready}
                onClick={() => story.ready && onPick(story.id)}
              >
                <img src={`/resources/play/${story.tile}.png`} alt="" />
                {story.ready ? (
                  <span className="picker-name">
                    <b>{story.title[lang]}</b>
                    <span>{story.text[lang]}</span>
                  </span>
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
