import { useCallback, useEffect, useRef, useState } from 'react';
import { playVoice, wordAt } from './speech';

// The voices of the exercise screen (SceneExercise.jsx), as in the teammate's prototype: every word shows up on
// the screen when it is spoken (with a blinking cursor while the text is being written).
//
// Three channels, one sentence at a time each:
//   'story'   the top of the screen (the narrator sets the scene, then Elena's sentence)
//   'avatar'  Tommaso's face in the question bar (descriptions of the pictures, hints, the review)
//   'card'    the chosen picture (the narrator's "Tommaso ... says:" and Tommaso's line)
// 'avatar' and 'card' stop each other. Both have priority over 'story': when one of them starts, the story goes
// on writing itself silently (at reading speed), so two voices never talk at the same time.
//
//   const narration = useNarration({ language, voice, slow });
//   narration.play('avatar', async (run) => {
//     run.wait('describe');                                 // empty text + cursor while the backend answers
//     const text = await fetchSomething();
//     if (await run.say('describe', text, 'male')) ...      // true = read to the end, false = stopped
//   });
//   narration.slots.describe   -> { text, words, typing }   words = how many words are shown
//   narration.talking.avatar   -> true only while that channel's voice is really playing (Tommaso's mouth moves);
//                                 not while the text or the audio is still being prepared, and never with the
//                                 voice off in Settings (the text is then written at reading speed, in silence)
// kind: 'pip' = the narrator's voice, 'female' / 'male' = the characters' voices (see utils/speech.js).

const WORD_MS = 330; // reading speed without voice (as in the prototype)
// Voices that don't say which word they are reading (e.g. Chrome's Google voices): the text follows the speaking
// speed measured with them, about 15 letters a second, from the moment the voice starts.
const CHAR_MS = 66;
const NO_WORDS_AFTER_MS = 150; // real word events, when the voice has them, take over as soon as they arrive
const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

export function useNarration({ language = 'en', voice = true, slow = false } = {}) {
  const [slots, setSlots] = useState({});
  const [talking, setTalking] = useState({});
  const runs = useRef({ story: null, avatar: null, card: null });
  const open = useRef(true);
  const settings = useRef({ language, voice, slow });
  useEffect(() => {
    settings.current = { language, voice, slow };
  }, [language, voice, slow]);

  const setSlot = useCallback((slot, value) => {
    if (!open.current) return;
    setSlots((all) => ({ ...all, [slot]: value }));
  }, []);
  const setTalk = useCallback((channel, on) => {
    if (!open.current) return;
    setTalking((all) => (all[channel] === on ? all : { ...all, [channel]: on }));
  }, []);

  const abort = useCallback((channel) => {
    const run = runs.current[channel];
    if (!run) return;
    run.aborted = true;
    runs.current[channel] = null;
    if (run.finish) run.finish();
    setTalk(channel, false);
  }, [setTalk]);

  const stopAll = useCallback(() => {
    Object.keys(runs.current).forEach(abort);
  }, [abort]);

  useEffect(() => {
    open.current = true;
    return () => {
      stopAll();
      open.current = false;
    };
  }, [stopAll]);

  const play = useCallback((channel, script) => {
    abort(channel);
    const other = channel === 'avatar' ? 'card' : channel === 'card' ? 'avatar' : null;
    if (other) {
      abort(other);
      if (runs.current.story) runs.current.story.silence();
    }
    const run = {
      aborted: false,
      silent: channel === 'story' && Boolean(runs.current.avatar || runs.current.card),
      finish: null,
      silence() {
        this.silent = true;
        if (this.toSilent) this.toSilent();
      },
      wait(slot) {
        if (!this.aborted) setSlot(slot, { text: '', words: 0, typing: true });
      },
      // Reads one text aloud and writes it word by word. Resolves true at the end, false if stopped.
      say(slot, text, kind = 'pip') {
        if (this.aborted) return Promise.resolve(false);
        const clean = (text || '').trim();
        const total = countWords(clean);
        return new Promise((resolve) => {
          let shown = 0;
          let finished = false;
          let ticker = null;
          let handle = null;
          let follow = null; // the text following an estimated speed (voice without word events)
          let heardWords = false;
          const show = (n) => {
            shown = Math.max(shown, Math.min(n, total));
            setSlot(slot, { text: clean, words: shown, typing: true });
          };
          const finish = () => {
            if (finished) return;
            finished = true;
            clearInterval(ticker);
            clearInterval(follow);
            clearTimeout(follow);
            if (handle) handle.stop();
            setSlot(slot, { text: clean, words: total, typing: false });
            setTalk(channel, false);
            this.finish = null;
            this.toSilent = null;
            resolve(!this.aborted);
          };
          const silently = () => {
            clearInterval(follow);
            clearTimeout(follow);
            const h = handle;
            handle = null;
            if (h) h.stop();
            setTalk(channel, false); // written without voice: nobody is talking, the mouth doesn't move
            if (ticker) return;
            const ms = WORD_MS * (settings.current.slow ? 1.25 : 1);
            ticker = setInterval(() => (shown >= total ? finish() : show(shown + 1)), ms);
          };
          this.finish = finish;
          this.toSilent = silently;
          show(0);
          if (!total) {
            finish();
            return;
          }
          if (this.silent || !settings.current.voice) {
            silently();
            return;
          }
          const { language: lang, slow } = settings.current;
          const mine = playVoice(clean, {
            language: lang, kind, slow,
            onStart: () => {
              if (handle !== mine) return;
              setTalk(channel, true);
              const startedAt = Date.now();
              const ms = clean.length * CHAR_MS * (slow ? 1.25 : 1);
              follow = setTimeout(() => {
                if (heardWords || finished) return;
                follow = setInterval(() => show(wordAt(clean, Math.min((Date.now() - startedAt) / ms, 1)) + 1), 100);
              }, NO_WORDS_AFTER_MS);
            },
            onProgress: (fraction) => {
              if (!heardWords) { // real word events: they take over from the estimate
                clearInterval(follow);
                clearTimeout(follow);
              }
              heardWords = true;
              show(wordAt(clean, fraction) + 1);
            },
          });
          handle = mine;
          mine.promise.then(() => {
            if (handle === mine) finish(); // not when it was silenced: then the ticker finishes it
          });
        });
      },
    };
    runs.current[channel] = run;
    const result = Promise.resolve()
      .then(() => script(run))
      .finally(() => {
        if (runs.current[channel] === run) runs.current[channel] = null;
      });
    result.catch(() => {});
    return result;
  }, [abort, setSlot, setTalk]);

  const clear = useCallback((...names) => {
    setSlots((all) => {
      const next = { ...all };
      names.forEach((n) => delete next[n]);
      return next;
    });
  }, []);

  // A text shown complete at once, without voice (e.g. the question bar back to its first text).
  const put = useCallback((slot, text) => {
    setSlot(slot, { text, words: countWords(text), typing: false });
  }, [setSlot]);

  const isPlaying = useCallback((channel) => Boolean(runs.current[channel]), []);

  return { slots, talking, play, abort, stopAll, clear, put, isPlaying };
}

// The text of a slot as far as it has been spoken (the first `words` words, with their spaces).
export function shownText(slot) {
  if (!slot || !slot.text) return '';
  if (slot.words >= countWords(slot.text)) return slot.text;
  const parts = slot.text.match(/\S+\s*/g) || [];
  return parts.slice(0, slot.words).join('').trimEnd();
}
