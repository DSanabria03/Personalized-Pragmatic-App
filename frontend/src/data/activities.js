// The activity categories of the therapist's "Activities" page, in the order of the Figma.
// The texts are in English; "it" has the Italian ones (take them with localCategory(category, lang)).
// "id" is the "category" of the stories in backend/data/stories. For now only Hidden requests has exercises
// (the story "The secret message"), so it is every child's current focus.
export const CATEGORIES = [
  {
    id: 'hidden_requests',
    title: 'Hidden requests',
    description: 'Explore what someone is really asking.',
    tagline: 'Small clues. A world of meaning.',
    icon: '/resources/therapist/message-circle.svg',
    focusTitle: 'Noticing hidden requests',
    focusText: (name) => `Help ${name} explore what someone might be asking for, even when they don’t say it directly.`,
    it: {
      title: 'Richieste nascoste',
      description: 'Scopri cosa sta chiedendo davvero qualcuno.',
      tagline: 'Piccoli indizi. Un mondo di significati.',
      focusTitle: 'Riconoscere le richieste nascoste',
      focusText: (name) => `Aiuta ${name} a capire cosa qualcuno potrebbe chiedere, anche quando non lo dice direttamente.`,
    },
  },
  {
    id: 'metonymies',
    title: 'Metonymies',
    description: 'Discover how one word can stand for another.',
    it: { title: 'Metonimie', description: 'Scopri come una parola può stare al posto di un’altra.' },
    icon: '/resources/therapist/replace.svg',
  },
  {
    id: 'truth_and_lies',
    title: 'Truth and lies',
    description: 'Look for clues in what people say.',
    it: { title: 'Verità e bugie', description: 'Cerca gli indizi in ciò che dicono le persone.' },
    icon: '/resources/therapist/messages-square.svg',
  },
  {
    id: 'metaphors',
    title: 'Metaphors',
    description: 'Find the meaning beyond the words.',
    it: { title: 'Metafore', description: 'Trova il significato oltre le parole.' },
    icon: '/resources/therapist/sparkles.svg',
  },
];

// A category with its texts in the language: localCategory(CATEGORIES[0], 'it').title === 'Richieste nascoste'
export const localCategory = (category, lang = 'en') => (category && lang === 'it' && category.it ? { ...category, ...category.it } : category);

export const getCategory = (id, lang = 'en') => localCategory(CATEGORIES.find((c) => c.id === id) || null, lang);

// What every child is practising for now.
export const CURRENT_FOCUS = CATEGORIES[0];
export const currentFocus = (lang = 'en') => localCategory(CURRENT_FOCUS, lang);

// Options of "Edit profile" (the backend checks the same values: SUPPORT_LEVELS in services/accounts.py).
export const SUPPORT_LEVELS = ['Guided', 'Supported', 'Independent'];

// How the child's page describes each support level ("...through play, with guided support and a focus on...").
export const SUPPORT_PHRASES = {
  en: { Guided: 'guided support', Supported: 'extra support', Independent: 'growing independence' },
  it: { Guided: 'un supporto guidato', Supported: 'un supporto in più', Independent: 'un’autonomia che cresce' },
};

// The support levels as shown (the values sent to the backend stay the English ones above).
export const SUPPORT_LABELS = {
  en: { Guided: 'Guided', Supported: 'Supported', Independent: 'Independent' },
  it: { Guided: 'Guidato', Supported: 'Supportato', Independent: 'Autonomo' },
};
export const WEEKLY_GOALS = [1, 2, 3, 4, 5, 6, 7];
