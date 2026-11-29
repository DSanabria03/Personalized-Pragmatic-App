// The stories on the "Let's play" page (Figma "MacBook Pro 14" - 42"), in the places of the design.
// box: [left, top, width, height] in Figma pixels, measured from the top-left corner of the grid
// (the grid is 1361 x 1652 in the design). Pictures are in public/resources/play/.
// Only stories with "ready: true" can be played; the others say "Coming soon".
// The pictures are only the drawing (transparent): the tile's colour is "color". "art": [top, height] in Figma
// pixels when the drawing doesn't fill the whole tile (it starts lower down).
export const GRID = { width: 1361, height: 1652 };

export const STORIES = [
  {
    tile: 'readers', box: [770, 0, 588, 350], color: '#ff499b', category: 'hidden_requests',
  },
  {
    tile: 'plane', box: [770, 353, 313, 307], color: '#766cff', art: [16, 291], category: 'metaphors',
  },
  {
    tile: 'sitting', box: [1086, 353, 272, 307], color: '#3423c7', category: 'truth_and_lies',
  },
  {
    tile: 'fork', box: [0, 663, 397, 326], color: '#edeeef', category: 'hidden_requests',
  },
  {
    tile: 'magnifier', box: [400, 663, 961, 326], color: '#c6f2fb', category: 'truth_and_lies',
  },
  {
    tile: 'puzzle', box: [0, 992, 753, 350], color: '#766cff', category: 'metonymies',
  },
  {
    tile: 'lab', box: [756, 992, 605, 660], color: '#3423c7', art: [139, 521], category: 'metaphors',
  },
  {
    tile: 'closed_door', box: [0, 1345, 313, 307], color: '#ff499b', category: 'hidden_requests',
    ready: true,
    id: 'the_closed_door',
    title: { en: 'The closed door', it: 'La porta chiusa' },
    text: {
      en: 'Elena has her hands full. What is she really asking?',
      it: 'Elena ha le mani piene. Cosa sta chiedendo davvero?',
    },
  },
  {
    tile: 'running', box: [316, 1345, 437, 307], color: '#e8e6fe', category: 'metonymies',
  },
];

// The big "Let's play" title box.
export const TITLE_BOX = [0, 0, 767, 660];

export const PLAYABLE = STORIES.filter((s) => s.ready);
export const storyById = (id) => STORIES.find((s) => s.id === id) || PLAYABLE[0];

// The four kinds of secret messages (Figma exercises 1-4), and how many each will have once all stories exist.
export const CATEGORIES = [
  { id: 'hidden_requests', name: { en: 'Hidden requests', it: 'Richieste nascoste' }, planned: 4, tone: 'primary' },
  { id: 'metonymies', name: { en: 'Metonymies', it: 'Metonimie' }, planned: 3, tone: 'pink' },
  { id: 'truth_and_lies', name: { en: 'Truth and lies', it: 'Verità e bugie' }, planned: 3, tone: 'mid' },
  { id: 'metaphors', name: { en: 'Metaphors', it: 'Metafore' }, planned: 2, tone: 'mid' },
];
