import { API } from '../api';

// Reading sentences aloud for the exercise screen (see playVoice below and utils/narration.js).
// The backend voice (Piper or ElevenLabs) is used when there is one, otherwise the browser's own voice.
// "Voice speed: Slow" in Settings plays everything a bit slower.

let providerPromise = null;
function backendVoice() {
  if (!providerPromise) {
    providerPromise = fetch(`${API}/api/tts/status`)
      .then((r) => r.json())
      .then((d) => d.provider || 'browser')
      .catch(() => 'browser');
  }
  return providerPromise;
}

const words = (text) => text.split(/\s+/).filter(Boolean);

// The number of the word at this point of the sentence (0..1), counted by letters, not by words.
export function wordAt(text, fraction) {
  const list = words(text);
  const total = list.reduce((n, w) => n + w.length + 1, 0);
  let seen = 0;
  for (let i = 0; i < list.length; i += 1) {
    seen += list[i].length + 1;
    if (seen / total >= fraction) return i;
  }
  return list.length - 1;
}

// One sentence read aloud, for the exercise screen (utils/narration.js): the backend voice when there is one,
// otherwise the browser's. kind: 'pip' (the narrator), 'female' or 'male'.
// onStart() when the audio really starts (the backend voice can take a moment to be made), onProgress(fraction 0..1)
// follows the audio, so the words can appear while they are spoken.
// Returns { promise, stop }: the promise ends when the audio has ended or stop() was called.
export function playVoice(text, {
  language = 'en', kind = 'pip', slow = false, onStart = () => {}, onProgress = () => {},
} = {}) {
  const lang = language === 'it' ? 'it' : 'en';
  let finished = false;
  let audio = null;
  let resolveDone;
  let safety = null;
  const promise = new Promise((resolve) => { resolveDone = resolve; });
  let started = false;
  const start = () => {
    if (started || finished) return;
    started = true;
    onStart();
  };
  const done = () => {
    if (finished) return;
    finished = true;
    clearTimeout(safety);
    resolveDone();
  };
  const stop = () => {
    if (finished) return;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (audio) audio.pause();
    done();
  };
  const startSafety = (extraMs = 0) => {
    clearTimeout(safety);
    safety = setTimeout(done, (2500 + text.length * 90) * (slow ? 1.3 : 1) + extraMs);
  };
  startSafety(60000);

  const withBrowser = () => {
    if (!('speechSynthesis' in window)) {
      done();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'it' ? 'it-IT' : 'en-US';
    utterance.rate = slow ? 0.78 : 0.95;
    utterance.pitch = kind === 'female' ? 1.3 : kind === 'male' ? 0.8 : 1;
    utterance.onstart = start;
    utterance.onboundary = (e) => {
      start();
      if (!finished && typeof e.charIndex === 'number') onProgress(e.charIndex / text.length);
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  };

  backendVoice()
    .then((provider) => {
      if (provider === 'browser') throw new Error('no backend voice');
      return fetch(`${API}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: lang, speaker: kind }),
      });
    })
    .then((r) => {
      if (!r.ok) throw new Error(`tts ${r.status}`);
      return r.blob();
    })
    .then((blob) => {
      if (finished) return undefined;
      const url = URL.createObjectURL(blob);
      audio = new Audio(url);
      audio.playbackRate = slow ? 0.82 : 1;
      const end = () => {
        URL.revokeObjectURL(url);
        done();
      };
      audio.onended = end;
      audio.onerror = end;
      audio.onplaying = start;
      audio.ontimeupdate = () => {
        if (audio.duration && !finished) onProgress(audio.currentTime / audio.duration);
      };
      startSafety();
      return audio.play();
    })
    .catch(() => {
      if (finished) return;
      startSafety();
      withBrowser();
    });

  return { promise, stop };
}
