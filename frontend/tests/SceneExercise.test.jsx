// The exercise screen: turns, one voice at a time. While the story, the question bar, a hint, the chosen picture
// or the review is talking (or the LLM is still writing), everything is locked. Tommaso's mouth moves only while his
// voice is really playing.
// The browser's voice is fake here: the test decides when each sentence starts and ends.
import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import SceneExercise from '../src/components/SceneExercise';
import { render, textOf } from './render';

const STORY = {
  id: 'the_closed_door', mode: 'observer', characters: { Elena: { voice: 'female' }, Tommaso: { voice: 'male' } },
  scenes: [{
    id: 'boxes_at_the_door', speaker: 'Elena', actor: 'Tommaso',
    situation: 'Elena arrives in front of the closed door.',
    quote: "I just can't open the door!",
    question: 'Which picture shows what is going to happen?',
    options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }, { id: 'C', text: 'C' }],
  }],
};
const BASE = '/api/stories/the_closed_door';
const SETUP = 'In the hallway Elena holds her boxes.';
const DESCRIPTION = 'Elena waits and Tommaso draws.';

// ---------- a fake voice: every sentence waits for start() and end() ----------
let utterances = [];
beforeEach(() => {
  utterances = [];
  window.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
  window.speechSynthesis = { speak: (u) => utterances.push(u), cancel() {} };
});
const settle = (ms = 0) => act(async () => { await new Promise((r) => { setTimeout(r, ms); }); });
const lastVoice = () => utterances[utterances.length - 1];

// Waits until a sentence containing `text` is being read, then (optionally) starts / ends it.
async function voiceFor(text) {
  for (let i = 0; i < 50; i += 1) {
    const u = utterances.find((x) => x.text.includes(text) && !x.done);
    if (u) return u;
    await settle(10);
  }
  throw new Error(`no voice for "${text}" (heard: ${utterances.map((u) => u.text).join(' | ')})`);
}
const start = (u) => act(async () => { u.onstart(); });
const end = async (u) => {
  await act(async () => {
    u.done = true;
    u.onend();
  });
  await settle();
};
async function say(text) {
  const u = await voiceFor(text);
  await start(u);
  await end(u);
}

// ---------- a backend whose answers can wait (the LLM still writing) ----------
function backend({ hold = [] } = {}) {
  const calls = [];
  const waiting = {};
  globalThis.fetch = async (url, options = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, body });
    const answers = {
      [BASE]: STORY,
      [`${BASE}/start`]: { run_id: 7 },
      [`${BASE}/setup`]: { setup: SETUP },
      [`${BASE}/describe`]: { description: body && body.option_id ? `Picture ${body.option_id} described.` : DESCRIPTION },
      [`${BASE}/intro`]: { intro: `Picture ${body && body.option_id}: Tommaso says:`, says: `Line ${body && body.option_id}` },
      [`${BASE}/hint`]: { hint: 'Look at her hands?' },
      [`${BASE}/review`]: body && body.child_answer === 'C'
        ? { is_correct: true, speech: 'Well done!' } : { is_correct: false, speech: 'Not yet.' },
      [`${BASE}/finish`]: { speech: 'Thank you!', summary: { solved: 1 } },
    };
    const data = answers[path];
    const reply = { ok: Boolean(data), status: data ? 200 : 404, json: async () => data || {} };
    const name = path.split('/').pop();
    if (hold.includes(name)) return new Promise((resolve) => { waiting[name] = () => resolve(reply); });
    return reply;
  };
  return { calls, release: (name) => act(async () => { waiting[name](); }) };
}

async function open(props = {}, options = {}) {
  const server = backend(options);
  const finished = [];
  const page = await render(
    <SceneExercise reduceMotion settings={{}} onFinished={(d) => finished.push(d)} onExit={() => {}} {...props} />,
  );
  await settle(700); // the story starts 0.6 s after loading, like the prototype
  return { page, finished, ...server };
}

// The opening turns: the story (narrator + Elena), then Tommaso describes what is happening.
async function openReady(props) {
  const screen = await open(props);
  await say(SETUP);
  await say("I just can't open the door!");
  await say(DESCRIPTION);
  return screen;
}

const cards = (page) => [...page.querySelectorAll('.ex-card')];
const hover = (el) => act(async () => {
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }));
});
const leave = (el) => act(async () => {
  el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
});
const press = (el) => act(async () => { el.click(); });
const locked = (page) => ({
  hint: page.querySelector('.ex-hint').disabled,
  review: page.querySelector('.ex-next').disabled,
  listen: page.querySelector('.ex-listen').disabled,
  cards: page.querySelector('.ex-cards').classList.contains('is-locked'),
});
const ALL_LOCKED = { hint: true, review: true, listen: true, cards: true };
const ALL_FREE = { hint: false, review: false, listen: false, cards: false };
const talking = (page) => page.querySelector('.ex-avatar').classList.contains('talking');
const bar = (page) => textOf(page.querySelector('.ex-describe'));
const count = (calls, name) => calls.filter((c) => c.path === `${BASE}/${name}`).length;

// A locked picture neither grows nor can be chosen.
async function expectPicturesDontReact(page, i = 1) {
  const before = cards(page).map((c) => c.className);
  await hover(cards(page)[i]);
  await press(cards(page)[i]);
  await leave(cards(page)[i]); // the mouse goes away again (a picture under the mouse reacts when the turn ends)
  expect(cards(page).map((c) => c.className)).toEqual(before);
}

describe('the opening: story, then the question bar', () => {
  it('is locked while the LLM is still writing the story', async () => {
    const { page, release } = await open({}, { hold: ['setup'] });
    expect(locked(page)).toEqual(ALL_LOCKED);
    await expectPicturesDontReact(page);
    expect(utterances).toHaveLength(0);
    await release('setup');
    await voiceFor(SETUP);
    expect(locked(page)).toEqual(ALL_LOCKED);
  });

  it('narrator, then Elena with her own voice, then Tommaso; the pictures unlock only at the end', async () => {
    const { page } = await open();
    const setup = await voiceFor(SETUP);
    expect(setup.pitch).toBe(1); // the narrator's voice
    await start(setup);
    expect(talking(page)).toBe(false); // the story is not Tommaso
    await end(setup);
    expect(textOf(page.querySelector('.ex-setup'))).toBe(SETUP);

    const quote = await voiceFor("I just can't open the door!");
    expect(quote.pitch).toBeGreaterThan(1); // a girl's voice
    expect(page.querySelector('.ex-hero-art').classList.contains('elena-speaks')).toBe(true);
    await start(quote);
    await end(quote);
    expect(locked(page)).toEqual(ALL_LOCKED);

    const description = await voiceFor(DESCRIPTION);
    expect(description.pitch).toBeLessThan(1); // Tommaso's voice
    expect(talking(page)).toBe(false); // the text is there, but his voice hasn't started yet
    await start(description);
    expect(talking(page)).toBe(true); // the mouth moves only now
    await expectPicturesDontReact(page);
    expect(locked(page)).toEqual(ALL_LOCKED);
    await end(description);
    expect(talking(page)).toBe(false); // and stops when he is done
    expect(bar(page)).toBe(DESCRIPTION);
    expect(locked(page)).toEqual(ALL_FREE);

    await hover(cards(page)[1]);
    expect(cards(page)[1].classList.contains('big')).toBe(true); // now the pictures react
    await say('Picture B described.');
  });

  it('the text follows the voice word by word, also with voices that don\'t say which word they read', async () => {
    const { page } = await open();
    const setup = await voiceFor(SETUP);
    const shown = () => textOf(page.querySelector('.ex-setup'));
    expect(shown()).toBe(''); // nothing before the voice starts
    await start(setup);
    await settle(600); // no word events: after 0.15 s the text follows the usual speed of the voice
    expect(shown().length).toBeGreaterThan(0);
    expect(shown().length).toBeLessThan(SETUP.length);
    await act(async () => { setup.onboundary({ charIndex: SETUP.indexOf('her') }); }); // real word events win
    expect(shown()).toBe('In the hallway Elena holds her');
    await end(setup);
    expect(shown()).toBe(SETUP);
  });

  it('with the voice off the texts are written in silence and Tommaso\'s mouth doesn\'t move', async () => {
    const { page } = await open({ voice: false });
    let mouthMoved = false;
    for (let i = 0; i < 60 && page.querySelector('.ex').classList.contains('is-busy'); i += 1) {
      if (talking(page)) mouthMoved = true;
      await settle(500); // reading speed: 330 ms a word
    }
    expect(utterances).toHaveLength(0);
    expect(mouthMoved).toBe(false);
    expect(bar(page)).toBe(DESCRIPTION);
    expect(locked(page)).toEqual(ALL_FREE);
  }, 30000);

  it('asks the LLM for everything in advance, in the order it is needed', async () => {
    const { calls } = await open();
    await settle(20);
    const llm = calls.map((c) => c.path.replace(`${BASE}/`, '') + (c.body?.option_id ? `-${c.body.option_id}` : ''))
      .filter((p) => /^(setup|describe|intro)/.test(p));
    expect(llm).toEqual(['setup', 'describe', 'describe-A', 'describe-B', 'describe-C', 'intro-A', 'intro-B', 'intro-C']);
    expect(utterances.map((u) => u.text)).toEqual([SETUP]); // nothing else is said yet
  });

  it('"Listen again" plays the story again, locked, without asking the LLM or reading the question bar again', async () => {
    const { page, calls } = await openReady();
    await press(page.querySelector('.ex-listen'));
    expect(locked(page)).toEqual(ALL_LOCKED);
    await say(SETUP);
    await say("I just can't open the door!");
    await settle(20);
    expect(locked(page)).toEqual(ALL_FREE);
    expect(count(calls, 'setup')).toBe(1);
    expect(utterances.filter((u) => u.text === DESCRIPTION)).toHaveLength(1);
  });
});

describe('choosing a picture', () => {
  it('its sentences are said at its top, everything locked meanwhile; the question bar does not change', async () => {
    const { page } = await openReady();
    await press(cards(page)[1]);
    expect(cards(page)[1].classList.contains('selected')).toBe(true);
    expect(locked(page)).toEqual(ALL_LOCKED);
    const intro = await voiceFor('Picture B: Tommaso says:');
    await start(intro);
    expect(talking(page)).toBe(false); // the narrator, not Tommaso's face
    await expectPicturesDontReact(page, 2);
    await end(intro);
    await say('"Line B"');
    expect(textOf(cards(page)[1].querySelector('.ex-cardbar'))).toBe('Picture B: Tommaso says:"Line B"');
    expect(bar(page)).toBe(DESCRIPTION);
    expect(locked(page)).toEqual(ALL_FREE);
  });

  it('choosing another picture replaces the texts', async () => {
    const { page } = await openReady();
    await press(cards(page)[0]);
    await say('Picture A');
    await say('"Line A"');
    await hover(cards(page)[2]);
    expect(cards(page)[0].classList.contains('selected')).toBe(false);
    await say('Picture C described.');
    await press(cards(page)[2]);
    await say('Picture C');
    await say('"Line C"');
    expect(textOf(cards(page)[0].querySelector('.ex-cardbar'))).toBe('');
    expect(cards(page)[2].classList.contains('selected')).toBe(true);
  });
});

describe('mouse over a picture', () => {
  it('Tommaso describes it in the question bar, once; everything is locked while he talks', async () => {
    const { page, calls } = await openReady();
    await hover(cards(page)[2]);
    expect(cards(page)[2].classList.contains('big')).toBe(true);
    expect(locked(page)).toEqual(ALL_LOCKED);
    const words = await voiceFor('Picture C described.');
    expect(words.pitch).toBeLessThan(1); // Tommaso's voice
    expect(talking(page)).toBe(false);
    await start(words);
    expect(talking(page)).toBe(true);
    await hover(cards(page)[0]); // the other pictures don't react meanwhile
    await press(cards(page)[0]);
    await leave(cards(page)[0]);
    expect(cards(page)[2].classList.contains('big')).toBe(true);
    expect(cards(page)[0].className).toBe('ex-card');
    await end(words);
    expect(talking(page)).toBe(false);
    expect(bar(page)).toBe('Picture C described.');
    expect(locked(page)).toEqual(ALL_FREE);

    await hover(cards(page)[0]); // another picture: described too
    await say('Picture A described.');
    await hover(cards(page)[2]); // already described: it only grows, the bar keeps the last text
    await settle(20);
    expect(cards(page)[2].classList.contains('big')).toBe(true);
    expect(locked(page)).toEqual(ALL_FREE);
    expect(bar(page)).toBe('Picture A described.');
    expect(utterances.filter((u) => u.text === 'Picture C described.')).toHaveLength(1);
    expect(calls.filter((c) => c.path === `${BASE}/describe` && c.body.option_id === 'C')).toHaveLength(1);

    await press(cards(page)[2]); // and can be chosen at once
    expect(cards(page)[2].classList.contains('selected')).toBe(true);
  });

  it('the picture under the mouse when a turn ends reacts then', async () => {
    const { page } = await openReady();
    await hover(cards(page)[2]);
    const words = await voiceFor('Picture C described.');
    await hover(cards(page)[0]); // the mouse moves on while Tommaso is talking: nothing happens yet
    expect(cards(page)[2].classList.contains('big')).toBe(true);
    await start(words);
    await end(words);
    await settle(20);
    expect(cards(page)[0].classList.contains('big')).toBe(true); // now it grows and is described
    await say('Picture A described.');
    expect(bar(page)).toBe('Picture A described.');
  });

  it('a picture that did not fit is not described (it does not react at all)', async () => {
    const { page } = await openReady();
    await press(cards(page)[1]);
    await say('Picture B');
    await say('"Line B"');
    await press(page.querySelector('.ex-next'));
    await settle(1000);
    await say('Not yet.');
    await settle(3500);
    await hover(cards(page)[1]);
    await settle(20);
    expect(utterances.some((u) => u.text === 'Picture B described.')).toBe(false);
    expect(locked(page)).toEqual(ALL_FREE);
  }, 15000);
});

describe('Hint', () => {
  it('Tommaso gives the clue in the question bar, locked while he talks', async () => {
    const { page, calls } = await openReady();
    await press(page.querySelector('.ex-hint'));
    expect(locked(page)).toEqual(ALL_LOCKED);
    const hint = await voiceFor('Look at her hands?');
    await start(hint);
    expect(talking(page)).toBe(true);
    await end(hint);
    expect(talking(page)).toBe(false);
    expect(bar(page)).toBe('Look at her hands?');
    expect(locked(page)).toEqual(ALL_FREE);
    await press(page.querySelector('.ex-hint'));
    await say('Look at her hands?');
    expect(calls.filter((c) => c.path.endsWith('/hint')).map((c) => c.body.previous))
      .toEqual([[], ['Look at her hands?']]);
  });
});

describe('Review the answer', () => {
  it('nothing chosen: Tommaso asks to choose first', async () => {
    const { page, calls } = await openReady();
    await press(page.querySelector('.ex-next'));
    await say('First click on the picture you choose');
    expect(count(calls, 'review')).toBe(0);
    expect(locked(page)).toEqual(ALL_FREE);
  });

  it('a wrong picture: Tommaso says why, then the bar is back (not read again) and the picture is locked', async () => {
    const { page, calls } = await openReady();
    await press(cards(page)[1]);
    await say('Picture B');
    await say('"Line B"');
    await press(page.querySelector('.ex-next'));
    expect(locked(page)).toEqual(ALL_LOCKED);
    await settle(1000);
    expect(page.querySelector('.ex-page').classList.contains('review')).toBe(true);
    const why = await voiceFor('Not yet.');
    await start(why);
    expect(talking(page)).toBe(true);
    await expectPicturesDontReact(page, 0);
    await end(why);
    expect(talking(page)).toBe(false);
    expect(textOf(page.querySelector('.ex-reviewtext'))).toBe('"Not yet."');
    await settle(2500); // stays long enough to be read (330 ms a word + 1.5 s)
    expect(page.querySelector('.ex-page').classList.contains('review')).toBe(false);
    expect(bar(page)).toBe(DESCRIPTION);
    await settle(1000);
    expect(locked(page)).toEqual(ALL_FREE);
    expect(utterances.filter((u) => u.text === DESCRIPTION)).toHaveLength(1); // shown, not read again

    // the wrong picture: visible, but it doesn't grow and can't be chosen
    expect(cards(page)[1].classList.contains('disabled')).toBe(true);
    await hover(cards(page)[1]);
    await press(cards(page)[1]);
    expect(cards(page)[1].className).toBe('ex-card disabled');
    expect(count(calls, 'review')).toBe(1);
    expect(calls.find((c) => c.path.endsWith('/review')).body).toMatchObject({ child_answer: 'B', attempt: 1, run_id: 7 });
  }, 15000);

  it('the right picture: congratulation, the pictures stay locked, the button goes to the end', async () => {
    const { page, calls, finished } = await openReady();
    await press(cards(page)[2]);
    await say('Picture C');
    await say('"Line C"');
    await press(page.querySelector('.ex-next'));
    await settle(1000);
    await say('Well done!');
    expect(locked(page)).toEqual({ hint: true, review: false, listen: false, cards: true });
    await expectPicturesDontReact(page, 0);
    await press(page.querySelector('.ex-next'));
    await settle(20);
    expect(calls.find((c) => c.path.endsWith('/finish')).body)
      .toMatchObject({ run_id: 7, solved_scene_ids: ['boxes_at_the_door'] });
    expect(finished).toEqual([{ speech: 'Thank you!', summary: { solved: 1 } }]);
  });
});

it('is in Italian too', async () => {
  const { page } = await open({ language: 'it' });
  expect(textOf(page)).toContain('Esercizio 1 di 4');
  expect(textOf(page.querySelector('.ex-hint'))).toBe('Indizio');
  expect(textOf(page.querySelector('.ex-next'))).toContain('Rivedi la risposta');
  expect(lastVoice().lang).toBe('it-IT');
});
