import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import KidHeader from './KidHeader';
import SpokenText from './SpokenText';
import { storyById } from '../data/stories';
import { useSpeech } from '../utils/speech';
import '../styles/Kid.css';

// The screen between "Let's play" and the story: Pip says hello and thanks the child for being there
// (written by the LLM: POST /api/stories/{id}/welcome, with a prepared sentence when the LLM is off),
// reads it aloud, and then the child starts the story. Pip says nothing about the story itself here.
const TEXT = {
  en: { kicker: 'A NEW STORY', thinking: 'Pip is thinking…', start: "Let's start", again: 'Listen again', back: '← All stories' },
  it: { kicker: 'UNA NUOVA STORIA', thinking: 'Pip sta pensando…', start: 'Iniziamo', again: 'Ascolta di nuovo', back: '← Tutte le storie' },
};

export default function StoryWelcome({ storyId, settings, pipName = 'Pip', pipImage = null, childName = null, onNavigate, onStart }) {
  const lang = settings.language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const story = storyById(storyId);
  const [line, setLine] = useState('');
  const { speak, stop, speaking, spoken } = useSpeech({
    language: lang, voice: settings.voice, slow: settings.voiceSpeed === 'slow',
  });
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    api(`/api/stories/${storyId}/welcome`, {
      method: 'POST',
      body: { language: lang, pip_name: pipName, child_name: childName || null },
    })
      .then((data) => data.welcome)
      .catch(() => (lang === 'it'
        ? `Ciao, sono ${pipName}! Grazie di essere qui con me oggi. Guardiamo insieme una piccola storia!`
        : `Hi, I'm ${pipName}! Thank you for being here with me today. Let's look at a little story together!`))
      .then((text) => {
        setLine(text);
        speak(text, 'pip');
      });
  }, [storyId, lang, pipName, childName, speak]);

  const start = () => {
    stop();
    onStart(storyId);
  };

  return (
    <div className="kid kid-welcome">
      <KidHeader onNavigate={(a) => { stop(); onNavigate(a); }} language={lang} />
      <main className="kid-main welcome-main">
        <button type="button" className="kid-back" onClick={() => { stop(); onNavigate('go_play'); }}>{t.back}</button>
        <section className="welcome-stage">
          <div className={`welcome-pip${speaking ? ' is-talking' : ''}`}>
            {pipImage ? <img src={pipImage} alt={pipName} /> : <img src="/resources/home/logo.png" alt={pipName} />}
          </div>
          <div className="welcome-bubble" aria-live="polite">
            <span className="kid-kicker">{pipName.toUpperCase()}</span>
            <p className="welcome-line">
              {line ? <SpokenText text={line} spoken={spoken} highlight={settings.highlightWords} /> : t.thinking}
            </p>
            {line && (
              <button type="button" className="kid-pill" onClick={() => speak(line, 'pip')} disabled={!!speaking}>
                🔊 {t.again}
              </button>
            )}
          </div>
        </section>

        <section className="welcome-story" style={{ background: story.color }}>
          <img src={`/resources/play/${story.tile}.png`} alt="" />
          <div className="welcome-story-text">
            <span className="kid-kicker">{t.kicker}</span>
            <h1>{story.title[lang]}</h1>
            <p>{story.text[lang]}</p>
            <button type="button" className="kid-button" onClick={start} disabled={!line}>
              {t.start} <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
