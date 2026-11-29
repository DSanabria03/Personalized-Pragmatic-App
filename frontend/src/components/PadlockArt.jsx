import { useText } from '../utils/i18n';
import '../styles/PadlockArt.css';

const ASSETS = '/resources/login';

// Left card of the log-in and the registration.
//   panel  optional image for its background (without it, plain lavender)
const TEXT = {
  en: { title: ['A little', 'support.', 'A world', 'of', 'discovery.'], art: 'Two characters holding up a padlock together' },
  it: { title: ['Un piccolo', 'aiuto.', 'Un mondo', 'di', 'scoperte.'], art: 'Due personaggi che sollevano insieme un lucchetto' },
};

export default function PadlockArt({ panel }) {
  const t = useText(TEXT);
  return (
    <>
      {/* From back to front: background, title, characters, circles */}
      <div className="auth-panel">{panel && <img src={panel} alt="" />}</div>
      {/* Same line breaks as the design */}
      <h1 className="auth-title">
        {t.title.map((line, i) => <span key={line}>{i > 0 && <br />}{line}{i < t.title.length - 1 && ' '}</span>)}
      </h1>
      <div className="padlock-characters" role="img" aria-label={t.art}>
        {/* Twice, like in Figma: the second copy makes the soft edges solid */}
        <img src={`${ASSETS}/characters.png`} alt="" />
        <img src={`${ASSETS}/characters.png`} alt="" />
      </div>
      <img className="padlock-ring" src={`${ASSETS}/ring.svg`} alt="" />
      <img className="padlock-dot-large" src={`${ASSETS}/dot-large.svg`} alt="" />
      <img className="padlock-dot-small" src={`${ASSETS}/dot-small.svg`} alt="" />
    </>
  );
}
