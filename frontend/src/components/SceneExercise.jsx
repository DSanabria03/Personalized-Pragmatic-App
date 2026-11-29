import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API, api } from '../api';
import { artFor } from '../data/storyArt';
import SpokenText from './SpokenText';
import { useSpeech } from '../utils/speech';
import { playChime } from '../utils/sounds';
import '../styles/SceneExercise.css';

// Exercise screen in the new design (Figma: "Exercise 1 · Hidden requests", Giovanni), for "observer" stories:
// Pip is the storyteller, the child watches a scene with two characters (e.g. Elena and Tommaso) and chooses
// which picture shows what happens next. Same backend and LLM as StoryPlay.jsx:
//
//   1. Pip (AI, middle bar) tells what is happening       -> /narrate      (LLM, spoken by Pip's voice)
//   2. Elena says her sentence (top, blue)                  -> from the story file
//   3. The child opens a picture and presses "Check"        -> /check (instant) + /answer (LLM) at the same time
//   4. In the chosen picture Tommaso says his line, Elena reacts, then Pip reacts (AI)
//   5. 1st try that doesn't fit: pause for the grown-up. Right answer (or 3rd try): Pip explains the secret message
//
// Animations: the SVGs (src/assets/stories/<story>/) are animated with CSS (SceneExercise.css). Every movement
// follows the voice: while someone speaks, the screen gets "talk-<character>" and that character's talking
// animation runs until the audio has ended. Settings "reduceMotion" (or the system setting) stops all movement.
//
// Usage in App.jsx:
//   <SceneExercise storyId="the_closed_door" language="en" voice therapistPause pipName="Milo" pipIdle="/..png"
//     onExit={() => ...} onFinished={(result) => ...} />

const UI = {
  en: {
    exercise: (n, total) => `Exercise ${n} of ${total}`,
    exit: 'My Pip',
    about: 'About',
    settings: 'Settings',
    help: 'Help',
    listen: 'Listen',
    hint: 'Hint',
    loading: 'Loading the story…',
    check: 'Check my answer',
    pick: 'Open a picture, then check your answer',
    review: 'Review the answer, before going to the next episode',
    results: 'See how you did ⭐',
    secret: 'The secret message',
    talkTitle: "Let's talk about it together",
    talkText: (name) => `What do you think ${name} really needs? Talk about it with your grown-up, then try again.`,
    grownUp: 'For the grown-up',
    ask: (name, quote) => `Ask: why did ${name} say “${quote}”? What does ${name} need?`,
    clue: 'Clue',
    show: 'Show the hidden meaning',
    hide: 'Hide',
    again: 'Try again',
    tried: 'Tried',
    open: 'Open this picture',
    whatHappens: 'What happens:',
    error: 'Something went wrong:',
    backend: 'Is the backend running on',
    back: 'Back',
  },
  it: {
    exercise: (n, total) => `Esercizio ${n} di ${total}`,
    exit: 'Il mio Pip',
    about: 'Chi siamo',
    settings: 'Impostazioni',
    help: 'Aiuto',
    listen: 'Ascolta',
    hint: 'Indizio',
    loading: 'Caricamento della storia…',
    check: 'Controlla la risposta',
    pick: "Apri un'immagine, poi controlla la risposta",
    review: "Rivedi la risposta prima di passare all'episodio successivo",
    results: 'Guarda come è andata ⭐',
    secret: 'Il messaggio segreto',
    talkTitle: 'Parliamone insieme',
    talkText: (name) => `Secondo te di cosa ha bisogno davvero ${name}? Parlane con un adulto, poi riprova.`,
    grownUp: "Per l'adulto",
    ask: (name, quote) => `Chiedi: perché ${name} ha detto “${quote}”? Di cosa ha bisogno ${name}?`,
    clue: 'Indizio',
    show: 'Mostra il significato nascosto',
    hide: 'Nascondi',
    again: 'Riprova',
    tried: 'Provata',
    open: 'Apri questa immagine',
    whatHappens: 'Cosa succede:',
    error: 'Qualcosa è andato storto:',
    backend: 'Il backend è avviato su',
    back: 'Indietro',
  },
};

const post = (path, body) => api(path, { method: 'POST', body });

// A character's voice from the story file ("characters": {"Elena": {"voice": "female"}}): 'female' or 'male'.
const voiceOf = (story, name) => story?.characters?.[name]?.voice || 'male';

// The SVG markup comes from our own files in src/assets (not from users), so it is safe to insert.
// The same object every time: React then never writes the SVG again, so running animations don't restart
// when the screen updates (e.g. every word that lights up while Pip reads).
function Art({ svg, className, label }) {
  const html = useMemo(() => ({ __html: svg }), [svg]);
  return <div className={`cdx-svg ${className || ''}`} role="img" aria-label={label} dangerouslySetInnerHTML={html} />;
}

export default function SceneExercise({
  storyId = 'the_closed_door',
  language = 'en',
  pipName = 'Pip',
  pipIdle = null,
  childName = null,
  voice = true,
  therapistPause = true,
  reduceMotion = false,
  settings = {},
  onNavigate,
  exerciseNumber = 1,
  exerciseTotal = 4,
  onExit,
  onFinished,
}) {
  const lang = language === 'it' ? 'it' : 'en';
  const t = UI[lang];
  const [story, setStory] = useState(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  // phase: loading -> intro -> choosing -> checking -> acting -> (talk) -> feedback -> finishing -> done
  const [phase, setPhase] = useState('loading');
  const [pipLine, setPipLine] = useState('');
  const [thinking, setThinking] = useState(false);
  const [quoteShown, setQuoteShown] = useState(false);
  const [open, setOpen] = useState(null); // the picture the child opened (big); null = all the same size
  const [preview, setPreview] = useState(null); // the picture under the mouse / keyboard: it grows and plays its scene
  const [chosen, setChosen] = useState(null); // the picture being checked
  const [cardLine, setCardLine] = useState(null); // { who: 'actor' | 'speaker', name, text } bubble in the picture
  const [emotion, setEmotion] = useState(null); // the speaker's reaction in the chosen picture
  const [attempt, setAttempt] = useState(1);
  const [tried, setTried] = useState([]);
  const [revealed, setRevealed] = useState(null); // { id, meaning }
  const [grownUp, setGrownUp] = useState(null);
  const [showMeaning, setShowMeaning] = useState(false);
  const [solved, setSolved] = useState([]);
  const [finishData, setFinishData] = useState(null);
  const [error, setError] = useState('');

  const run = useRef(0);
  const runIdRef = useRef(null);
  const resultsRef = useRef({});
  const hoverTimer = useRef(null);
  const hoverSpeaking = useRef(false);
  const highlight = settings.highlightWords !== false;

  // Reading aloud (utils/speech.js): `speaking` says who talks, so the right character moves;
  // `spoken` is the word being read now ("Highlight words" in Settings).
  const { speak, stop, speaking, spoken } = useSpeech({
    language: lang, voice, slow: settings.voiceSpeed === 'slow',
  });

  const stopAll = useCallback(() => {
    run.current += 1;
    clearTimeout(hoverTimer.current);
    stop();
  }, [stop]);

  const playScene = useCallback(
    async (loadedStory, index, myRun) => {
      const scene = loadedStory.scenes[index];
      setSceneIndex(index);
      setAttempt(1);
      setTried([]);
      setRevealed(null);
      setOpen(null); // all pictures start the same size; the one the child opens grows
      setChosen(null);
      setCardLine(null);
      setEmotion(null);
      setGrownUp(null);
      setShowMeaning(false);
      setQuoteShown(false);
      setPhase('intro');
      setPipLine('');
      setThinking(true);
      try {
        const data = await post(`/api/stories/${storyId}/narrate`, {
          scene_id: scene.id, language: lang, pip_name: pipName, child_name: childName,
        });
        if (run.current !== myRun) return;
        setThinking(false);
        setPipLine(data.narration);
        await speak(data.narration, 'pip');
        if (run.current !== myRun) return;
        setQuoteShown(true);
        await speak(scene.quote, 'speaker', voiceOf(loadedStory, scene.speaker)); // Elena's exact sentence from the story file
        if (run.current === myRun) setPhase('choosing');
      } catch (e) {
        if (run.current === myRun) setError(String(e));
      }
    },
    [storyId, lang, pipName, childName, speak],
  );

  useEffect(() => {
    stopAll();
    const myRun = run.current;
    setPhase('loading');
    fetch(`${API}/api/stories/${storyId}?language=${lang}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Story '${storyId}' could not be loaded (${r.status})`);
        return r.json();
      })
      .then(async (data) => {
        if (run.current !== myRun) return;
        setStory(data);
        resultsRef.current = {};
        runIdRef.current = null;
        try {
          const started = await post(`/api/stories/${storyId}/start`, { language: lang });
          runIdRef.current = started.run_id;
        } catch {
          /* not logged in: play without saving */
        }
        if (run.current === myRun) playScene(data, 0, myRun);
      })
      .catch((e) => run.current === myRun && setError(String(e)));
    return stopAll;
  }, [storyId, lang, playScene, stopAll]);

  const scene = story ? story.scenes[sceneIndex] : null;
  const art = scene ? artFor(storyId, scene.id) : null;
  const busy = speaking !== null || thinking;

  const check = async () => {
    if (phase !== 'choosing' || !open || tried.includes(open)) return;
    setPreview(null);
    const myRun = run.current;
    const optionId = open;
    setPhase('checking');
    setChosen(optionId);
    setTried((list) => [...list, optionId]);
    setCardLine(null);
    setEmotion(null);
    try {
      const body = {
        scene_id: scene.id, child_answer: optionId, attempt, language: lang,
        pip_name: pipName, child_name: childName, run_id: runIdRef.current,
      };
      // /check answers at once (story file), /answer waits for Pip's AI sentence: the characters play meanwhile.
      const pipReply = post(`/api/stories/${storyId}/answer`, body);
      pipReply.catch(() => {});
      const c = await post(`/api/stories/${storyId}/check`, body);
      if (run.current !== myRun) return;
      const result = resultsRef.current[scene.id] || { scene_id: scene.id, attempts: 0, solved: false };
      result.attempts = attempt;
      if (c.is_correct) result.solved = true;
      resultsRef.current[scene.id] = result;
      setPhase('acting');

      // 1) Tommaso does what the child chose and says his line (in the picture)
      if (c.actor && c.actor.says) {
        setCardLine({ who: 'actor', name: c.actor.name, text: c.actor.says });
        await speak(c.actor.says, 'actor', voiceOf(story, c.actor.name));
        if (run.current !== myRun) return;
      }
      // 2) Elena reacts
      setEmotion(c.reaction.emotion);
      setCardLine({ who: 'speaker', name: c.reaction.speaker, text: c.reaction.says });
      await speak(c.reaction.says, 'speaker', voiceOf(story, c.reaction.speaker));
      if (run.current !== myRun) return;

      // 3) Pip reacts (AI). The thinking dots stay until it arrives.
      setThinking(true);
      const r = await pipReply;
      if (run.current !== myRun) return;
      setThinking(false);
      if (r.scene_done) {
        setRevealed({ id: r.correct_answer, meaning: r.hidden_meaning });
        setOpen(r.correct_answer);
        if (r.is_correct) setSolved((list) => [...list, scene.id]);
        if (settings.soundEffects) playChime();
      }
      setPipLine(r.speech);
      await speak(r.speech, 'pip');
      if (run.current !== myRun) return;

      if (r.scene_done) {
        setPhase('feedback');
      } else if (r.outcome === 'retry' && therapistPause) {
        setGrownUp(r.for_grown_up || null);
        setPhase('talk');
      } else {
        setAttempt((a) => a + 1);
        setOpen(null);
        setChosen(null);
        setCardLine(null);
        setEmotion(null);
        setPhase('choosing');
      }
    } catch (e) {
      if (run.current === myRun) setError(String(e));
    }
  };

  // Hovering a picture: after a short moment Pip reads its sentence ("What happens: ...") aloud.
  // Moving away stops the reading. Only while the child is choosing, never during the story's own lines.
  const startPreview = (option) => {
    setPreview(option.id);
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => {
      hoverSpeaking.current = true;
      speak(`${t.whatHappens} ${option.preview}`, 'pip').then(() => { hoverSpeaking.current = false; });
    }, 350);
  };
  const endPreview = () => {
    setPreview(null);
    clearTimeout(hoverTimer.current);
    if (hoverSpeaking.current) stop();
  };

  const tryAgain = () => {
    setAttempt((a) => a + 1);
    setOpen(null); // the pictures are the same size again
    setChosen(null);
    setCardLine(null);
    setEmotion(null);
    setShowMeaning(false);
    setPhase('choosing');
  };

  const askHint = async () => {
    if (busy || !scene) return;
    const myRun = run.current;
    try {
      const data = await post(`/api/stories/${storyId}/hint`, { scene_id: scene.id, language: lang });
      if (run.current !== myRun) return;
      setPipLine(data.hint);
      await speak(data.hint, 'pip');
    } catch {
      /* no hint: nothing happens */
    }
  };

  const listenAgain = () => {
    if (busy || !scene) return;
    setQuoteShown(true);
    speak(scene.quote, 'speaker', voiceOf(story, scene.speaker));
  };

  const next = async () => {
    const myRun = run.current;
    if (sceneIndex + 1 < story.scenes.length) {
      playScene(story, sceneIndex + 1, myRun);
      return;
    }
    setPhase('finishing');
    setThinking(true);
    const data = await post(`/api/stories/${storyId}/finish`, {
      language: lang, pip_name: pipName, child_name: childName, solved_scene_ids: solved,
      run_id: runIdRef.current, results: Object.values(resultsRef.current),
    }).catch(() => ({ speech: '', summary: null }));
    if (run.current !== myRun) return;
    setFinishData(data);
    setThinking(false);
    setPipLine(data.speech);
    await speak(data.speech, 'pip');
    if (run.current === myRun) setPhase('done');
  };

  if (error) {
    return (
      <main className="cdx">
        <p>{t.error} {error}</p>
        <p>{t.backend} {API}?</p>
        <button type="button" className="cdx-pill" onClick={onExit}>{t.back}</button>
      </main>
    );
  }

  // Classes that drive the animations (see SceneExercise.css)
  const sp = art ? art.speakerClass : 'speaker';
  const ac = art ? art.actorClass : 'actor';
  const talkClass = speaking === 'speaker' ? `talk-${sp}` : speaking === 'actor' ? `talk-${ac}` : '';
  const stillClass = reduceMotion ? 'cdx-still' : '';

  return (
    <main className={`cdx ${stillClass}`}>
      {/* Top bar */}
      <header className="cdx-header">
        <button type="button" className="cdx-logo" aria-label="Home"
          onClick={() => { stopAll(); if (onNavigate) onNavigate('go_home'); else if (onExit) onExit(); }}>
          <img src="/resources/home/logo.png" alt="" />
        </button>
        <nav className="cdx-nav">
          <span>{t.about}</span>
          <button type="button" onClick={() => { stopAll(); if (onNavigate) onNavigate('go_settings'); }}>{t.settings}</button>
          <span>{t.help}</span>
        </nav>
        <div className="cdx-progress" aria-label={t.exercise(exerciseNumber, exerciseTotal)}>
          <span>{t.exercise(exerciseNumber, exerciseTotal)}</span>
          <div className="cdx-steps">
            {Array.from({ length: exerciseTotal }, (_, i) => (
              <i key={i} className={i < exerciseNumber - 1 ? 'is-done' : i === exerciseNumber - 1 ? 'is-now' : ''} />
            ))}
          </div>
        </div>
        <button type="button" className="cdx-link" onClick={() => { stopAll(); if (onExit) onExit(); }}>{t.exit}</button>
      </header>

      {/* 1. The scene: what happens + Elena's sentence + the animated characters */}
      <section className="cdx-stage">
        <div className="cdx-story">
          <p className="cdx-situation">{scene ? scene.situation : t.loading}</p>
          {scene && (
            <p className={`cdx-quote ${quoteShown ? 'is-shown' : ''} ${speaking === 'speaker' && !cardLine ? 'is-speaking' : ''}`}>
              “<SpokenText text={scene.quote} spoken={spoken} highlight={highlight} />”
            </p>
          )}
          {scene && (
            <button type="button" className="cdx-listen" onClick={listenAgain} disabled={busy}>
              <span aria-hidden="true">🔊</span> {t.listen}
            </button>
          )}
        </div>
        {art && (
          <Art
            svg={art.scene}
            label={scene.situation}
            className={`cdx-scene ${['loading', 'intro'].includes(phase) ? 'cdx-arriving' : ''} ${!cardLine ? talkClass : ''} ${speaking === 'speaker' && !cardLine ? `mute-${ac}` : ''}`}
          />
        )}
      </section>

      {/* 2. The question + Pip (the AI) + Hint */}
      <section className="cdx-bar">
        <h2 className="cdx-question">{scene ? scene.question : ''}</h2>
        <div className="cdx-divider" />
        <div className={`cdx-pip ${speaking === 'pip' ? 'is-speaking' : ''}`}>
          <img src={pipIdle || '/resources/icon.png'} alt={pipName} className="cdx-pip-face" />
          <p className="cdx-pip-text" aria-live="polite">
            {thinking ? <span className="cdx-dots" aria-label={`${pipName} is thinking`}><i /><i /><i /></span>
              : <SpokenText text={pipLine} spoken={spoken} highlight={highlight} />}
          </p>
        </div>
        <button type="button" className="cdx-hint" onClick={askHint}
          disabled={busy || !['choosing', 'talk'].includes(phase)}>{t.hint}</button>
      </section>

      {/* Pause for the grown-up after the first picture that doesn't fit */}
      {phase === 'talk' && scene && (
        <section className="cdx-talk">
          <strong>💬 {t.talkTitle}</strong>
          <p>{t.talkText(scene.speaker)}</p>
          <details>
            <summary>{t.grownUp}</summary>
            <p>{t.ask(scene.speaker, scene.quote)}</p>
            {grownUp && grownUp.hint && <p><strong>{t.clue}:</strong> {grownUp.hint}</p>}
            {grownUp && grownUp.hidden_meaning && (
              <p>
                <button type="button" className="cdx-link" onClick={() => setShowMeaning((v) => !v)}>
                  {showMeaning ? t.hide : t.show}
                </button>
                {showMeaning && <span> {grownUp.hidden_meaning}</span>}
              </p>
            )}
          </details>
          <button type="button" className="cdx-pill" onClick={tryAgain}>{t.again}</button>
        </section>
      )}

      {/* 3. The three pictures. The open one is big, so the whole picture is visible. */}
      {scene && (
        <section className="cdx-cards">
          {scene.options.map((option, i) => {
            const isOpen = open === option.id;
            const isChosen = chosen === option.id;
            const isRight = revealed && revealed.id === option.id;
            const isTried = tried.includes(option.id) && !isRight && !isChosen;
            // Hover preview: the picture grows, plays what starts to happen and shows a short sentence.
            // On touch screens there is no hover, so opening a picture (tap) shows the same preview.
            const canPreview = phase === 'choosing' && !tried.includes(option.id) && option.preview;
            const isPreview = canPreview && (preview ? preview === option.id : isOpen);
            const isBig = preview && phase === 'choosing' ? preview === option.id : isOpen;
            const cls = [
              'cdx-card',
              isBig ? 'is-open' : '',
              isPreview ? 'is-preview' : '',
              isChosen ? 'is-chosen' : '',
              isRight ? 'is-right' : '',
              isTried ? 'is-tried' : '',
            ].join(' ');
            return (
              <button
                key={option.id}
                type="button"
                className={cls}
                aria-pressed={isOpen}
                aria-label={`${i + 1}. ${t.open}`}
                disabled={phase !== 'choosing'}
                onClick={() => setOpen(option.id)}
                onMouseEnter={() => canPreview && startPreview(option)}
                onMouseLeave={endPreview}
                onFocus={() => canPreview && startPreview(option)}
                onBlur={endPreview}
              >
                {art && art.options[option.id] && (
                  <Art
                    svg={art.options[option.id]}
                    label={option.text}
                    className={`cdx-option ${isPreview ? `cdx-play cdx-play-${option.id}` : ''} ${isChosen ? talkClass : ''} ${isChosen && emotion ? `emo-${emotion}` : ''} ${isRight ? 'emo-happy' : ''}`}
                  />
                )}
                <span className="cdx-arrow" aria-hidden="true">{isRight ? '✓' : '→'}</span>
                {isTried && <span className="cdx-tried">{t.tried}</span>}
                {isPreview && (
                  <span className="cdx-preview" aria-live="polite">
                    <b>{t.whatHappens}</b>{' '}
                    <SpokenText text={`${t.whatHappens} ${option.preview}`} spoken={spoken} highlight={highlight}
                      skip={t.whatHappens.split(' ').length} />
                  </span>
                )}
                {isChosen && cardLine && (
                  <span className={`cdx-bubble cdx-bubble-${cardLine.who} ${speaking ? 'is-speaking' : ''}`}>
                    <b>{cardLine.name}</b> “<SpokenText text={cardLine.text} spoken={spoken} highlight={highlight} />”
                  </span>
                )}
              </button>
            );
          })}
        </section>
      )}

      {/* Secret message, once found */}
      {revealed && ['feedback', 'finishing', 'done'].includes(phase) && (
        <section className="cdx-secret">
          <span>{t.secret}</span>
          <p>{revealed.meaning}</p>
        </section>
      )}

      {/* 4. The big pink button */}
      {phase === 'choosing' && (
        <button type="button" className="cdx-main" onClick={check} disabled={!open || tried.includes(open)}>
          <span>{open && !tried.includes(open) ? t.check : t.pick}</span><span aria-hidden="true">⟶</span>
        </button>
      )}
      {phase === 'feedback' && !busy && (
        <button type="button" className="cdx-main" onClick={next}>
          <span>{t.review}</span><span aria-hidden="true">⟶</span>
        </button>
      )}
      {phase === 'done' && (
        <button type="button" className="cdx-main"
          onClick={() => { stopAll(); if (onFinished) onFinished(finishData); else if (onExit) onExit(); }}>
          <span>{t.results}</span><span aria-hidden="true">⟶</span>
        </button>
      )}
    </main>
  );
}
