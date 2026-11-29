// Every screen in Italian: each text the English screen shows (also placeholders, labels for screen readers,
// alt texts and tooltips) must be different in Italian. Only names and words that are the same in both
// languages may stay. (The kid screens that take the language as a prop are tested where they are.)
import { describe, expect, it } from 'vitest';
import AddChild from '../src/components/AddChild';
import ChildCode from '../src/components/ChildCode';
import ChildLogin from '../src/components/ChildLogin';
import ChildSetup from '../src/components/ChildSetup';
import Home from '../src/components/Home';
import TherapistLogin from '../src/components/Login';
import TherapistActivities from '../src/components/TherapistActivities';
import TherapistChild from '../src/components/TherapistChild';
import TherapistChildren from '../src/components/TherapistChildren';
import TherapistDashboard from '../src/components/TherapistDashboard';
import TherapistRegister from '../src/components/TherapistRegister';
import childEn from './fixtures/child-en.json';
import childIt from './fixtures/child-it.json';
import children from './fixtures/children.json';
import storiesEn from './fixtures/stories-en.json';
import storiesIt from './fixtures/stories-it.json';
import { fakeBackend, render, settle } from './render';

const session = { token: 't', role: 'therapist', name: 'Dr. Emma', practice: 'Little Steps Therapy' };
const noop = () => {};

// The same in both languages: names, codes, numbers, brands, and the language names themselves.
const SAME = new Set([
  'Dr. Emma', 'Dan', 'DAN', 'Pip', 'Pip 1', 'Pip 2', 'Pip 3', 'Pip 4', 'PIP001', 'Little Steps Therapy', 'Home',
  'Email', 'Password', 'XP', 'English', 'Italiano',
  'Elena', 'Mike', 'Tom', 'Jim',              // the characters of the stories
  'Speech and language therapist',            // the therapist's role is free text saved in the database
]);
const isEmail = (text) => /^\S+@\S+\.\w+$/.test(text);    // placeholders like "you@practice.com"
// Known to stay in English for now: the names of the exercises come from their ids ("ready_to_order").
const KNOWN_ENGLISH = [/^Ready to order$/, /^Spilled water$/, /^Waiting for the bill$/, /^Boxes at the door$/];

// The texts a person can see or hear on the screen.
function textsOf(page) {
  const texts = new Set();
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.add(node.textContent);
  page.querySelectorAll('[placeholder], [aria-label], [alt], [title]').forEach((el) => {
    for (const name of ['placeholder', 'aria-label', 'alt', 'title']) if (el.hasAttribute(name)) texts.add(el.getAttribute(name));
  });
  return [...texts].map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => /[a-z]{2}/i.test(t));
}

async function draw(screen, routes, language) {
  fakeBackend(routes(language));
  const page = await render(screen(), { language });
  await settle();
  return page;
}

// The English texts that are still in the Italian screen, and the Italian texts.
async function compare(screen, routes) {
  const english = textsOf(await draw(screen, routes, 'en'));
  document.body.innerHTML = '';
  const italian = textsOf(await draw(screen, routes, 'it'));
  const left = english.filter((t) => italian.includes(t) && !SAME.has(t) && !isEmail(t) && !KNOWN_ENGLISH.some((re) => re.test(t)));
  return { left, italian: italian.join(' | ') };
}

const therapistData = (lang) => ({
  '/api/children': children,
  '/api/children/1': lang === 'it' ? childIt : childEn,
  '/api/stories': lang === 'it' ? storiesIt : storiesEn,
  '/api/me': { role: 'child', therapist: { display_name: 'Dr. Emma', practice: 'Little Steps Therapy' } },
});

// Each screen, and some Italian texts it must show (so a screen that draws nothing doesn't pass).
const SCREENS = {
  'Home (with About, the story, Join, the header)': [() => <Home onNavigate={noop} />,
    ['Benvenuto', 'Accedi', 'Chi siamo', 'Due esploratori che guardano con un cannocchiale e un binocolo']],
  'Therapist login': [() => <TherapistLogin onNavigate={noop} onLogin={noop} />, ['Bentornato', 'Inserisci la password']],
  'Therapist register': [() => <TherapistRegister onNavigate={noop} onLogin={noop} />, ['Nome e cognome', 'Logopedista']],
  'Add a child': [() => <AddChild onNavigate={noop} therapistName="Dr. Emma" onCreated={noop} />, ['Nome o soprannome', '8 anni']],
  'Child code': [() => <ChildCode onNavigate={noop} onOpenProfile={noop} child={{ id: 1, name: 'Dan', code: 'PIP001' }} />,
    ['Bambino registrato', 'Copia il codice']],
  'Child login': [() => <ChildLogin onNavigate={noop} onLogin={noop} />, ['Il tuo codice di accesso', 'Carattere 1 del codice']],
  'Choose your Pip': [() => <ChildSetup onNavigate={noop} onComplete={noop} />, ['Scegli il tuo Pip', 'Collegato con Dr. Emma']],
  'Overview': [() => <TherapistDashboard session={session} onNavigate={noop} onLogout={noop} onOpenChild={noop} />,
    ['I tuoi piccoli esploratori', 'Dan', '8 anni', 'Richieste nascoste']],
  'Children': [() => <TherapistChildren session={session} onNavigate={noop} onLogout={noop} onOpenChild={noop} />,
    ['Aggiungi un bambino', 'Dan']],
  "A child's page": [() => <TherapistChild session={session} childId={1} onNavigate={noop} onLogout={noop} onOpenChild={noop} />,
    ['Uno sguardo più da vicino al percorso di ogni piccolo esploratore.', 'Primi passi']],
  'Activities': [() => <TherapistActivities session={session} onNavigate={noop} onLogout={noop} onPreview={noop} />,
    ['Scegli un’attività e rendi tuoi gli esercizi.', 'Elena arriva davanti alla porta chiusa']],
};

describe('every screen in Italian', () => {
  for (const [name, [screen, mustShow]] of Object.entries(SCREENS)) {
    it(name, async () => {
      const { left, italian } = await compare(screen, therapistData);
      expect(left).toEqual([]);
      for (const text of mustShow) expect(italian).toContain(text);
    });
  }
});
