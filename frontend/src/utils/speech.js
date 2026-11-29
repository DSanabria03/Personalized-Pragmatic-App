import { useCallback, useEffect, useRef, useState } from 'react';
import { API } from '../api';

// Reading sentences aloud, shared by the welcome screen and the exercise.
//   speak(text, who, voice)
//                     who: 'pip' | 'speaker' | 'actor' (which character moves on the screen).
//                     voice: 'female' | 'male', the voice of that character (from the story's "characters");
//                     Pip always has Pip's own voice. Returns a promise that ends when the audio has ended,
//                     so the next step (and the next animation) only starts then.
//   stop()            stops whatever is being read (the promise of that sentence ends too).
//   speaking          who is talking now (null = nobody): the screen moves that character.
//   spoken            { text, word } the sentence being read and the number of the word being read now
//                     (for "Highlight words" in Settings).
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

export function useSpeech({ language = 'en', voice = true, slow = false } = {}) {
  const lang = language === 'it' ? 'it' : 'en';
  const [speaking, setSpeaking] = useState(null);
  const [spoken, setSpoken] = useState(null);
  const stopCurrent = useRef(() => {});
  const audioRef = useRef(null);
  const open = useRef(false); // is the screen that reads still open?

  const stop = useCallback(() => {
    stopCurrent.current();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (audioRef.current) audioRef.current.pause();
  }, []);

  // Nothing keeps talking after the screen is closed, and nothing starts talking then either: e.g. Pip's welcome
  // sentence (LLM) can arrive after the child already went back to "All stories", and must not be read there.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      stop();
    };
  }, [stop]);

  const speak = useCallback(
    (text, who = 'pip', voiceOf = 'male') =>
      new Promise((resolve) => {
        const kind = who === 'pip' ? 'pip' : voiceOf === 'female' ? 'female' : 'male';
        stopCurrent.current();
        if (!text || !open.current) {
          resolve();
          return;
        }
        let finished = false;
        let safety = null;
        let ticker = null;
        const showWord = (fraction) => {
          const word = wordAt(text, Math.min(Math.max(fraction, 0), 1));
          setSpoken((s) => (s && s.text === text && s.word === word ? s : { text, word }));
        };
        const done = () => {
          if (finished) return;
          finished = true;
          clearTimeout(safety);
          clearInterval(ticker);
          setSpeaking(null);
          setSpoken(null);
          resolve();
        };
        stopCurrent.current = done;
        setSpeaking(who);
        showWord(0);

        // Voice off (or no voice at all): the sentence is "read" silently, at reading speed.
        const readSilently = () => {
          const ms = (1200 + text.length * 55) * (slow ? 1.25 : 1);
          const start = Date.now();
          clearInterval(ticker);
          ticker = setInterval(() => showWord((Date.now() - start) / ms), 120);
          clearTimeout(safety);
          safety = setTimeout(done, ms);
        };
        if (!voice) {
          readSilently();
          return;
        }
        const startSafety = (extraMs = 0) => {
          clearTimeout(safety);
          safety = setTimeout(done, (2500 + text.length * 90) * (slow ? 1.3 : 1) + extraMs);
        };
        startSafety(60000);

        const withBrowser = () => {
          if (!('speechSynthesis' in window)) {
            readSilently();
            return;
          }
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = lang === 'it' ? 'it-IT' : 'en-US';
          utterance.rate = slow ? 0.78 : 0.95;
          // the browser has no girl's / boy's voice to choose: a higher or lower Pip
          utterance.pitch = kind === 'female' ? 1.3 : kind === 'male' ? 0.8 : 1;
          utterance.onboundary = (e) => {
            if (!finished && typeof e.charIndex === 'number') showWord(e.charIndex / text.length);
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
              // the backend has three voices: Pip's, a girl's and a boy's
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
            const audio = new Audio(url);
            audio.playbackRate = slow ? 0.82 : 1;
            audioRef.current = audio;
            const end = () => {
              URL.revokeObjectURL(url);
              done();
            };
            audio.onended = end;
            audio.onerror = end;
            audio.ontimeupdate = () => {
              if (audio.duration) showWord(audio.currentTime / audio.duration);
            };
            startSafety();
            return audio.play();
          })
          .catch(() => {
            if (finished) return;
            startSafety();
            withBrowser();
          });
      }),
    [lang, voice, slow],
  );

  return { speak, stop, speaking, spoken };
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
