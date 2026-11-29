import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { API, api } from '../api';
import { buildClosedDoor, floatBubbles } from '../utils/exerciseRig';
import { shownText, useNarration } from '../utils/narration';
import { playChime } from '../utils/sounds';
import '../styles/SceneExercise.css';

// Exercise screen of "observer" stories (Figma 749:1454 "Exercise 1 · Hidden requests"), built like the team's
// animated prototype (exercise.html), with the team's later changes to the order of the voices.
// The child watches a scene (Elena can't open the door with her boxes, Tommaso is drawing) and chooses which
// picture shows what happens next.
//
// The screen works in TURNS. Only one voice at a time, never two together: while a turn is running everything is
// locked (the pictures don't grow or react, Hint, "Listen again" and the pink button do nothing).
//   1. The story (top): the narrator sets the scene (LLM, POST /setup), then Elena says her sentence (story file).
//      While Elena speaks the thought bubbles pop up and Tommaso fades back. "Listen again" plays it again.
//   2. The question bar: Tommaso (the face; his mouth moves only while his voice is playing) describes what is
//      happening (LLM, POST /describe). Turns 1 and 2 run one after the other when the screen opens.
//   3. Then the pictures can be chosen. Mouse over a picture: it grows and, the first time only, Tommaso describes in
//      the question bar what happens in it (LLM, POST /describe with option_id; a turn: locked until he is done).
//      Click: it is chosen and plays its scene, and at its top the narrator says "Tommaso ... says:" (LLM,
//      POST /intro) and Tommaso's line.
//   4. Hint: Tommaso gives a new clue in the question bar (LLM, POST /hint).
//   5. "Review the answer" (Figma 854:33): the question bar keeps only Tommaso, bigger, who says why it fits or not
//      (POST /review, the answer is saved). A picture that doesn't fit is locked (visible, but it doesn't grow) and the
//      question bar goes back to its first text, without reading it again. The right one gets his congratulation
//      (LLM); then the same button goes to the end of the story (POST /finish -> onFinished).
// The LLM texts are asked in advance, one after the other (setup, the question bar, the 3 descriptions, the 3
// introductions), while the story is being told, so each voice can start as soon as its turn comes.
// Every text appears word by word while it is read aloud (utils/narration.js). The characters are animated with
// GSAP (utils/exerciseRig.js, drawings in data/closedDoorArt.js); Settings "Reduce motion" keeps them still.
//
// Usage in App.jsx:
//   <SceneExercise storyId="the_closed_door" language="en" voice reduceMotion settings={settings}
//     onNavigate={...} onExit={() => ...} onFinished={(result) => ...} />

const UI = {
  en: {
    exercise: (n, total) => `Exercise ${n} of ${total}`,
    exit: 'My Pip', about: 'About', settings: 'Settings', help: 'Help', home: 'Home',
    listen: 'Listen again', hint: 'Hint',
    loading: 'Loading the story…',
    review: 'Review the answer, before going to the next episode',
    firstClick: 'First click on the picture you choose, then review your answer!',
    heroLabel: 'Elena holds a stack of boxes in front of a door while Tommaso writes on a sheet of paper',
    cards: [
      'Picture 1: Elena keeps the boxes balanced, Tommaso holds his pencil',
      'Picture 2: Elena at the door, Tommaso keeps writing',
      'Picture 3: Tommaso opens the door for Elena',
    ],
    error: 'Something went wrong:', backend: 'Is the backend running on', back: 'Back',
  },
  it: {
    exercise: (n, total) => `Esercizio ${n} di ${total}`,
    exit: 'Il mio Pip', about: 'Chi siamo', settings: 'Impostazioni', help: 'Aiuto', home: 'Home',
    listen: 'Ascolta di nuovo', hint: 'Indizio',
    loading: 'Caricamento della storia…',
    review: "Rivedi la risposta prima di passare all'episodio successivo",
    firstClick: "Prima clicca sull'immagine che scegli, poi rivedi la tua risposta!",
    heroLabel: 'Elena tiene una pila di scatole davanti a una porta mentre Tommaso scrive su un foglio',
    cards: [
      'Immagine 1: Elena tiene in equilibrio le scatole, Tommaso tiene la matita',
      'Immagine 2: Elena alla porta, Tommaso continua a scrivere',
      'Immagine 3: Tommaso apre la porta a Elena',
    ],
    error: 'Qualcosa è andato storto:', backend: 'Il backend è avviato su', back: 'Indietro',
  },
};

// The scenes that have animated drawings (utils/exerciseRig.js). Other scenes show empty pictures.
const ART = { the_closed_door: ['boxes_at_the_door'] };
// Each picture's drawing: the part of the 651 x 637 card that is shown, and the floor line.
const CARD_VIEW = [
  { viewBox: '0 0 651 637', floor: 'M-145 565.5H837' },
  { viewBox: '-323 0 651 637', floor: 'M-453 567.5H541' },
  { viewBox: '-323 0 651 637', floor: 'M-625 567.5H375' },
];
const MOUTH = ['/resources/exercise/tommaso-mouth-0.png', '/resources/exercise/tommaso-mouth-1.png',
  '/resources/exercise/tommaso-mouth-2.png'];
const MOUTH_SEQ = [1, 2, 0, 2]; // frames from Figma "Slide 4:3 - 4", looped while Tommaso talks
const FRAME = { width: 1512, height: 2044, maxScale: 1.25 };
const READ_MS_PER_WORD = 330; // a sentence of the review stays this long per word (+1.5 s) before going back

const post = (path, body) => api(path, { method: 'POST', body });
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const now = () => Date.now();
const msSince = (start) => Date.now() - start;
const quoted = (text) => `"${text}"`;

// A text written word by word (narration slot), with the blinking cursor while it is being written.
function Typed({ slot, as: Tag = 'span', className = '', children }) {
  const typing = slot && slot.typing;
  return (
    <Tag className={`${className} ${typing ? 'ex-typing' : ''}`.trim()}>
      {slot ? shownText(slot) : children}
    </Tag>
  );
}

export default function SceneExercise({
  storyId = 'the_closed_door',
  language = 'en',
  childName = null,
  voice = true,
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
  const narration = useNarration({ language: lang, voice, slow: settings.voiceSpeed === 'slow' });
  const { slots, talking, play, clear, put } = narration;

  const [story, setStory] = useState(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [error, setError] = useState('');
  const [scale, setScale] = useState(1);
  const [busy, setBusyState] = useState(true); // a turn is running: everything is locked
  const [big, setBigState] = useState(0); // the picture that is big (under the mouse)
  const [selected, setSelectedState] = useState(null); // the chosen picture (border + its scene plays)
  const [disabled, setDisabled] = useState([]); // pictures that didn't fit: locked
  const [heroSpeaker, setHeroSpeaker] = useState(null); // 'elena' while she speaks
  const [invite, setInvite] = useState(true); // "Listen again" pulses until it is pressed
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewOn, setReviewOn] = useState(false);
  const [solved, setSolved] = useState(false); // the right picture was found: the button goes on
  const [mouth, setMouth] = useState(0);

  const stageRef = useRef(null);
  const heroRef = useRef(null);
  const cardRefs = useRef([]);
  const rig = useRef(null);
  const runId = useRef(null);
  const alive = useRef(true);
  // what the async steps read (always the current value)
  const st = useRef({
    busy: true, turn: false, solved: false, selected: null, disabled: [], chosen: -1, attempt: 1,
    cache: {}, hints: [], results: {}, described: new Set(), pointer: null, // pointer: the picture under the mouse
  });

  const scene = story ? story.scenes[sceneIndex] : null;
  const options = scene ? scene.options : [];
  const hasArt = Boolean(scene && (ART[storyId] || []).includes(scene.id));
  const still = reduceMotion || (typeof window !== 'undefined' && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canChoose = !busy && !solved; // the pictures react (grow, can be chosen)

  // ---------- the frame scaled to the width ----------
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const fit = () => setScale(Math.min((el.clientWidth || window.innerWidth) / FRAME.width, FRAME.maxScale));
    fit();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', fit);
      return () => window.removeEventListener('resize', fit);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [story]);

  // ---------- Tommaso's mouth, only while his voice is playing ----------
  useEffect(() => {
    if (!talking.avatar) return undefined;
    let i = 0;
    const timer = setInterval(() => {
      i = (i + 1) % MOUTH_SEQ.length;
      setMouth(MOUTH_SEQ[i]);
    }, 120);
    return () => clearInterval(timer);
  }, [talking.avatar]);

  // ---------- the characters ----------
  useEffect(() => {
    if (!hasArt || !heroRef.current) return undefined;
    const heroChars = heroRef.current.querySelector('.chars');
    const cardChars = cardRefs.current.map((c) => c && c.querySelector('.chars'));
    if (!heroChars || cardChars.some((c) => !c)) return undefined;
    const built = buildClosedDoor({ heroChars, cardChars });
    rig.current = built;
    let stopBubbles = () => {};
    if (!still) {
      built.hero.start();
      stopBubbles = floatBubbles(heroRef.current.querySelectorAll('.bubble'));
    }
    return () => {
      stopBubbles();
      built.destroy();
      rig.current = null;
      heroChars.replaceChildren();
      cardChars.forEach((c) => c.replaceChildren());
    };
  }, [hasArt, still]);

  const setSelected = (value) => {
    st.current.selected = value;
    setSelectedState(value);
  };

  // ---------- turns: one at a time ----------
  const setBusy = useCallback((value) => {
    st.current.busy = value;
    if (alive.current) setBusyState(value);
  }, []);

  // Runs one turn if no other is running. Everything stays locked until it ends.
  const runTurn = useCallback(async (turn) => {
    if (st.current.turn) return false;
    st.current.turn = true;
    setBusy(true);
    try {
      await turn();
    } finally {
      st.current.turn = false;
      if (alive.current) setBusy(false);
    }
    return true;
  }, [setBusy]);

  // ---------- the LLM texts, asked once and in advance ----------
  // Each text is asked only once (the same promise for everyone who needs it); on error, the fallback.
  const ask = useCallback((key, path, body, pick, fallback) => {
    const { cache } = st.current;
    if (!cache[key]) cache[key] = post(`/api/stories/${storyId}/${path}`, body).then(pick).catch(() => fallback);
    return cache[key];
  }, [storyId]);

  const texts = useCallback((theScene) => {
    const base = { scene_id: theScene.id, language: lang };
    return {
      setup: () => ask('setup', 'setup', base, (d) => d.setup, theScene.situation),
      describe: () => ask('describe', 'describe', base, (d) => d.description, theScene.situation),
      picture: (option) => ask(`picture-${option.id}`, 'describe', { ...base, option_id: option.id },
        (d) => d.description, option.preview || option.text),
      intro: (option) => ask(`intro-${option.id}`, 'intro', { ...base, option_id: option.id }, (d) => d, null),
    };
  }, [ask, lang]);

  // One after the other, in the order they are needed (Ollama answers one request at a time).
  const askInAdvance = useCallback((theScene) => {
    const get = texts(theScene);
    const steps = [...theScene.options.map((o) => () => get.picture(o)), ...theScene.options.map((o) => () => get.intro(o))];
    steps.reduce((chain, step) => chain.then(step), get.setup().then(get.describe));
  }, [texts]);

  // ---------- turn 1: the story at the top ----------
  const tellStory = useCallback((theStory, theScene) => play('story', async (run) => {
    setHeroSpeaker(null);
    clear('quote');
    run.wait('setup');
    const text = await texts(theScene).setup();
    if (run.aborted) return;
    if (!(await run.say('setup', text, 'pip'))) return;
    // Elena speaks: bubbles appear above her, Tommaso fades back
    setHeroSpeaker('elena');
    const female = theStory.characters?.[theScene.speaker]?.voice !== 'male';
    await run.say('quote', quoted(theScene.quote), female ? 'female' : 'male');
    setTimeout(() => { if (alive.current) setHeroSpeaker(null); }, 700);
  }), [clear, play, texts]);

  // ---------- turn 2: the question bar, what is happening ----------
  const describeScene = useCallback((theScene) => play('avatar', async (run) => {
    run.wait('describe');
    const text = await texts(theScene).describe();
    if (run.aborted) return;
    await run.say('describe', text, 'male');
  }), [play, texts]);

  // ---------- loading ----------
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    let timer = null;
    fetch(`${API}/api/stories/${storyId}?language=${lang}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Story '${storyId}' could not be loaded (${r.status})`);
        return r.json();
      })
      .then(async (data) => {
        if (cancelled) return;
        setStory(data);
        const first = data.scenes[0];
        askInAdvance(first);
        try {
          const started = await post(`/api/stories/${storyId}/start`, { language: lang });
          runId.current = started.run_id;
        } catch {
          /* not logged in: play without saving */
        }
        if (cancelled) return;
        timer = setTimeout(() => runTurn(async () => {
          await tellStory(data, first);
          if (alive.current) await describeScene(first);
        }), 600); // as in the prototype
      })
      .catch((e) => !cancelled && setError(String(e)));
    return () => {
      cancelled = true;
      alive.current = false;
      clearTimeout(timer);
    };
  }, [storyId, lang, askInAdvance, describeScene, runTurn, tellStory]);

  // ---------- the pictures ----------
  const clearCardTexts = () => {
    clear(...options.flatMap((_, i) => [`intro-${i}`, `line-${i}`]));
    st.current.chosen = -1;
  };

  // One picture big at a time; another picture under the mouse stops the chosen one's scene.
  const setBig = (i) => {
    const s = st.current;
    if (s.busy || s.solved || s.disabled.includes(i)) return false;
    if (s.selected !== null && s.selected !== i) {
      if (rig.current) rig.current.cards[s.selected].stop();
      setSelected(null);
    }
    setBigState(i);
    return true;
  };

  // Mouse over a picture (or keyboard focus): it grows, and the first time Tommaso describes it in the question bar.
  // A turn: until he is done the picture stays big and nothing else reacts.
  const hoverCard = (i) => {
    const s = st.current;
    if (!setBig(i) || s.described.has(i)) return;
    s.described.add(i);
    const option = options[i];
    runTurn(() => play('avatar', async (run) => {
      run.wait('describe');
      const text = await texts(scene).picture(option);
      if (run.aborted) return;
      await run.say('describe', text, 'male');
    }));
  };

  // Click: the picture is chosen, plays its scene, and the narrator and Tommaso speak at its top.
  const pickCard = (i) => {
    const s = st.current;
    if (s.busy || s.solved || s.disabled.includes(i)) return;
    setBig(i);
    if (s.selected !== i) {
      setSelected(i);
      if (rig.current && !still) rig.current.cards[i].start();
    }
    if (s.chosen === i) return; // its sentences are already there
    clearCardTexts();
    s.chosen = i;
    const option = options[i];
    runTurn(() => play('card', async (run) => {
      run.wait(`intro-${i}`);
      const data = await texts(scene).intro(option);
      if (run.aborted || !data) {
        clear(`intro-${i}`);
        return;
      }
      if (!(await run.say(`intro-${i}`, data.intro, 'pip'))) return;
      await run.say(`line-${i}`, quoted(data.says), 'male');
    }));
  };

  const disableCard = (i) => {
    const s = st.current;
    if (s.selected === i) {
      if (rig.current) rig.current.cards[i].stop();
      setSelected(null);
    }
    s.disabled = [...s.disabled, i];
    setDisabled(s.disabled);
    const next = options.findIndex((_, j) => !s.disabled.includes(j));
    if (next >= 0) setBigState(next);
  };

  // ---------- turn: Hint, an indirect clue in the question bar ----------
  const giveHint = () => {
    const s = st.current;
    if (s.busy || s.solved) return;
    runTurn(() => play('avatar', async (run) => {
      run.wait('describe');
      const text = await post(`/api/stories/${storyId}/hint`, { scene_id: scene.id, language: lang, previous: s.hints })
        .then((d) => d.hint).catch(() => '');
      if (run.aborted) return;
      if (!text) { // no hint: the question bar shows what it showed before
        put('describe', await texts(scene).describe());
        return;
      }
      if (await run.say('describe', text, 'male')) s.hints = [...s.hints, text];
    }));
  };

  // When a turn ends with the mouse already on a picture, that picture reacts now (it gets no new "mouse enter").
  const hoverRef = useRef(hoverCard);
  useEffect(() => {
    hoverRef.current = hoverCard;
  });
  useEffect(() => {
    const { pointer } = st.current;
    if (!busy && pointer !== null) hoverRef.current(pointer);
  }, [busy]);

  const listenAgain = () => {
    if (st.current.busy) return;
    setInvite(false);
    runTurn(() => tellStory(story, scene));
  };

  // ---------- turn: Review the answer ----------
  const review = () => {
    const s = st.current;
    if (s.busy) return;
    if (s.solved) {
      finish();
      return;
    }
    const i = s.selected;
    if (i === null) { // nothing chosen yet
      runTurn(() => play('avatar', (run) => run.say('describe', t.firstClick, 'male')));
      return;
    }
    const option = options[i];
    runTurn(async () => {
      clear('review');
      setReviewMode(true); // the question bar keeps only Tommaso, who slides left and grows (CSS, 0.9 s)
      await wait(950);
      if (!alive.current) return;
      setReviewOn(true);
      const attempt = s.attempt;
      const started = now();
      let result = null;
      await play('avatar', async (run) => {
        run.wait('review');
        result = await post(`/api/stories/${storyId}/review`, {
          scene_id: scene.id, child_answer: option.id, attempt, language: lang,
          child_name: childName, run_id: runId.current,
        }).catch(() => null);
        if (!result) return;
        s.attempt += 1;
        const r = s.results[scene.id] || { scene_id: scene.id, attempts: 0, solved: false };
        r.attempts = attempt;
        if (result.is_correct) r.solved = true;
        s.results[scene.id] = r;
        await run.say('review', result.speech, 'male');
      });
      if (!alive.current) return;
      if (result && result.is_correct) { // stays in the congratulation layout; the pictures stay locked
        if (settings.soundEffects) playChime();
        s.solved = true;
        setSolved(true);
        return;
      }
      // leave the sentence on screen long enough to be read, then go back
      const words = result ? result.speech.split(/\s+/).length : 0;
      await wait(Math.max(1200, words * READ_MS_PER_WORD + 1500 - msSince(started)));
      if (!alive.current) return;
      setReviewOn(false);
      setReviewMode(false); // back to the question bar, with its first text (not read again)
      put('describe', await texts(scene).describe());
      clearCardTexts();
      if (result) disableCard(i); // that picture can't be chosen again
      await wait(900);
      if (alive.current) clear('review');
    });
  };

  // The end: next scene, or the results of the story (StoryEnd)
  const finish = async () => {
    const s = st.current;
    if (sceneIndex + 1 < story.scenes.length) {
      const nextScene = story.scenes[sceneIndex + 1];
      Object.assign(s, { chosen: -1, attempt: 1, cache: {}, hints: [], disabled: [], solved: false, described: new Set() });
      setSelected(null);
      setDisabled([]);
      setBigState(0);
      setSolved(false);
      setReviewMode(false);
      setReviewOn(false);
      clear('review', 'describe', ...options.flatMap((_, i) => [`intro-${i}`, `line-${i}`]));
      setSceneIndex(sceneIndex + 1);
      askInAdvance(nextScene);
      runTurn(async () => {
        await tellStory(story, nextScene);
        if (alive.current) await describeScene(nextScene);
      });
      return;
    }
    s.turn = true;
    setBusy(true);
    const results = Object.values(s.results);
    const data = await post(`/api/stories/${storyId}/finish`, {
      language: lang, pip_name: 'Pip', child_name: childName, run_id: runId.current, results,
      solved_scene_ids: results.filter((r) => r.solved).map((r) => r.scene_id),
    }).catch(() => ({ speech: '', summary: null }));
    if (!alive.current) return;
    narration.stopAll();
    if (onFinished) onFinished(data);
    else if (onExit) onExit();
  };

  const leave = (action) => {
    narration.stopAll();
    if (action && onNavigate) onNavigate(action);
    else if (onExit) onExit();
  };

  if (error) {
    return (
      <main className="ex ex-error">
        <p>{t.error} {error}</p>
        <p>{t.backend} {API}?</p>
        <button type="button" onClick={() => leave()}>{t.back}</button>
      </main>
    );
  }

  const abs = (name) => `ex-abs ${name}`;

  return (
    <main className={`ex ${busy ? 'is-busy' : ''}`}>
      <div className="ex-stage" ref={stageRef} style={{ height: FRAME.height * scale }}>
        <div className={`ex-page ${reviewMode ? 'review' : ''}`} style={{ transform: `scale(${scale})` }}>
          <div className={abs('ex-hero-bg')} />
          <button type="button" className={abs('ex-logo')} aria-label={t.home} onClick={() => leave('go_home')}>
            <img src="/resources/home/logo.png" alt="" />
          </button>
          <span className={abs('ex-nav')} style={{ left: 111 }}>{t.about}</span>
          <button type="button" className={abs('ex-nav')} style={{ left: 208 }} onClick={() => leave('go_settings')}>
            {t.settings}
          </button>
          <span className={abs('ex-nav')} style={{ left: 302 }}>{t.help}</span>
          <button type="button" className={abs('ex-nav')} style={{ left: 1355 }} onClick={() => leave()}>{t.exit}</button>
          <div className={abs('ex-progress')}>
            <p>{t.exercise(exerciseNumber, exerciseTotal)}</p>
            <div className="ex-steps">
              {Array.from({ length: exerciseTotal }, (_, i) => <i key={i} className={i < exerciseNumber ? 'on' : ''} />)}
            </div>
          </div>

          {/* 1. The story */}
          <div className={abs('ex-story')} />
          <div className={abs('ex-storytext')} aria-live="polite">
            <Typed slot={slots.setup} as="p" className="ex-setup">{scene ? '' : t.loading}</Typed>
            <Typed slot={slots.quote} as="p" className="ex-quote" />
          </div>
          {scene && (
            <button type="button" className={`${abs('ex-listen')} ${invite && !busy ? 'invite' : ''}`}
              onClick={listenAgain} disabled={busy}>
              <svg width="19" height="19" viewBox="0 0 19 19" fill="none" aria-hidden="true">
                <path d="M8.7 4L4.8 7.1H2.4V11.9H4.8L8.7 15V4Z" strokeWidth="1.7" strokeLinejoin="round" stroke="#E8E6FE" />
                <path d="M11.9 6.3C13.5 7.9 13.5 11.1 11.9 12.7M14.3 4C17.4 7.1 17.4 11.9 14.3 15" strokeWidth="1.7"
                  strokeLinecap="round" stroke="#E8E6FE" />
              </svg>
              {t.listen}
            </button>
          )}

          <svg ref={heroRef} className={`${abs('ex-hero-art')} ${heroSpeaker === 'elena' ? 'elena-speaks' : ''}`}
            viewBox="0 0 1512 960" role="img" aria-label={t.heroLabel}>
            <path d="M171 903.5H1323" stroke="#000" />
            <g className="chars" />
            <g className="bubble"><circle className="pop p3" cx="824" cy="426" r="21.5" strokeWidth="15" stroke="#79E7FF" fill="none" /></g>
            <g className="bubble"><circle className="pop p2" cx="878.5" cy="443.5" r="11.5" fill="#79E7FF" /></g>
            <g className="bubble"><circle className="pop p1" cx="848" cy="501" r="5" fill="#79E7FF" /></g>
          </svg>

          {/* 2. The question + Tommaso's face + Hint */}
          <div className={abs('ex-panel')} />
          <p className={abs('ex-question')}>{scene ? scene.question : ''}</p>
          <div className={abs('ex-divider')} />
          <div className={`${abs('ex-avatar')} ${talking.avatar ? 'talking' : ''}`} aria-hidden="true">
            {MOUTH.map((src, i) => <img key={src} src={src} alt="" className={i === (talking.avatar ? mouth : 0) ? 'on' : ''} />)}
          </div>
          <div className={abs('ex-describe')} aria-live="polite">
            <Typed slot={slots.describe} as="p" className="ex-setup" />
          </div>
          <button type="button" className={abs('ex-hint')} onClick={giveHint} disabled={!scene || busy || solved}>
            {t.hint}
          </button>
          <p className={`${abs('ex-reviewtext')} ${reviewOn ? 'on' : ''}`} aria-live="polite">
            &quot;<Typed slot={slots.review} />&quot;
          </p>

          {/* 3. The three pictures: always visible; they react only when they can be chosen */}
          <div className={`${abs('ex-cards')} ${canChoose ? '' : 'is-locked'}`}>
            {options.map((option, i) => {
              const isDisabled = disabled.includes(i);
              const active = canChoose && !isDisabled;
              const view = CARD_VIEW[i] || CARD_VIEW[1];
              const cls = ['ex-card', big === i && !isDisabled ? 'big' : '', selected === i ? 'selected' : '',
                isDisabled ? 'disabled' : ''].filter(Boolean).join(' ');
              return (
                <div key={option.id} ref={(el) => { cardRefs.current[i] = el; }} className={cls}
                  tabIndex={active ? 0 : -1} role="button" aria-pressed={selected === i}
                  aria-disabled={!active || undefined} aria-label={t.cards[i] || option.text}
                  onMouseEnter={() => { st.current.pointer = i; hoverCard(i); }}
                  onMouseLeave={() => { if (st.current.pointer === i) st.current.pointer = null; }}
                  onFocus={() => hoverCard(i)}
                  onClick={() => pickCard(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pickCard(i);
                    }
                  }}
                >
                  <div className="ex-scene">
                    <svg viewBox={view.viewBox}>
                      <path d={view.floor} stroke="#000" />
                      <g className="chars" />
                    </svg>
                  </div>
                  <div className="ex-cardbar" aria-live="polite">
                    <Typed slot={slots[`intro-${i}`]} as="p" className="ex-intro" />
                    <Typed slot={slots[`line-${i}`]} as="p" className="ex-line" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. The pink button */}
          <button type="button" className={abs('ex-next')} onClick={review} disabled={busy || !scene}>
            {t.review}
            <svg width="71" height="18" viewBox="0 0 71 18" fill="none" aria-hidden="true">
              <path d="M69 9H1M61 17L69 9L61 1" strokeWidth="2" strokeLinecap="round" stroke="white" />
            </svg>
          </button>
        </div>
      </div>
    </main>
  );
}
