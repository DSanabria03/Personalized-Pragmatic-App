// A sentence that Pip (or a character) reads aloud. With "Highlight words" on in Settings, the word being read
// lights up (yellow, like in the Settings preview), so the child can follow along.
//   text   the whole sentence that is read aloud (as given to speak())
//   skip   how many words at the start are not shown here (e.g. "What happens:" written as a label)
export default function SpokenText({ text, spoken, highlight = true, skip = 0 }) {
  if (!text) return null;
  const parts = text.split(/(\s+)/).filter((p) => p !== '');
  let word = -1;
  const out = [];
  parts.forEach((part, i) => {
    const isSpace = /^\s+$/.test(part);
    if (!isSpace) word += 1;
    if (word < skip) return;
    if (isSpace) {
      if (word >= skip && out.length) out.push(part);
      return;
    }
    const lit = highlight && spoken && spoken.text === text && spoken.word === word;
    out.push(
      <span key={i} className={lit ? 'kid-word is-read' : 'kid-word'}>
        {part}
      </span>,
    );
  });
  return out;
}
