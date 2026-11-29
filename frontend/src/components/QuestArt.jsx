import { useText } from '../utils/i18n';
import '../styles/QuestArt.css';

const ASSETS = '/resources/quest';

// Left card of "add a child" and of the child's code.
const TEXT = {
  en: { title: ['Their', 'quest', 'starts', 'with you.'], map: 'An explorer reading a map', lookout: 'An explorer looking into the distance' },
  it: { title: ['La loro', 'avventura', 'inizia', 'con te.'], map: 'Un’esploratrice che legge una mappa', lookout: 'Un esploratore che guarda lontano' },
};

export default function QuestArt() {
  const t = useText(TEXT);
  return (
    <>
      {/* From back to front: background with its circles, title, characters */}
      <img className="quest-panel" src={`${ASSETS}/panel.svg`} alt="" />
      {/* Same line breaks as the design */}
      <h1 className="auth-title">
        {t.title.map((line, i) => <span key={line}>{i > 0 && <br />}{line}{i < t.title.length - 1 && ' '}</span>)}
      </h1>
      <img className="quest-map" src={`${ASSETS}/map.svg`} alt={t.map} />
      <img className="quest-lookout" src={`${ASSETS}/lookout.svg`} alt={t.lookout} />
    </>
  );
}
