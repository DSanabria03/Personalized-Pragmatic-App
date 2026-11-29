import { useText } from '../utils/i18n';
import '../styles/DiscoveryArt.css';

const ASSETS = '/resources/child-login';
const CIRCLES = '/resources/login';

// Left card of the child log-in and of "Choose your Pip". Static.
const TEXT = {
  en: { title: ['Big finds', 'start', 'small.'], art: 'Three children looking at a little plant together' },
  it: { title: ['Grandi', 'scoperte', 'in piccolo.'], art: 'Tre bambini che guardano insieme una piccola pianta' },
};

export default function DiscoveryArt() {
  const t = useText(TEXT);
  return (
    <>
      {/* From back to front: background, title, characters, circles */}
      <div className="auth-panel discovery-panel" />
      {/* Same line breaks as the design */}
      <h1 className="auth-title">
        {t.title.map((line, i) => <span key={line}>{i > 0 && <br />}{line}{i < t.title.length - 1 && ' '}</span>)}
      </h1>
      <div className="discovery-characters" role="img" aria-label={t.art}>
        {/* Like in Figma: two white fills behind the picture, two small details on top */}
        <img className="discovery-white-large" src={`${ASSETS}/white-large.svg`} alt="" />
        <img className="discovery-white-small" src={`${ASSETS}/white-small.svg`} alt="" />
        <div className="discovery-picture"><img src={`${ASSETS}/characters.png`} alt="" /></div>
        <img className="discovery-detail-left" src={`${ASSETS}/detail-left.svg`} alt="" />
        <div className="discovery-detail-right"><img src={`${ASSETS}/detail-right.svg`} alt="" /></div>
      </div>
      <img className="discovery-ring" src={`${CIRCLES}/ring.svg`} alt="" />
      <img className="discovery-dot-large" src={`${CIRCLES}/dot-large.svg`} alt="" />
      <img className="discovery-dot-small" src={`${CIRCLES}/dot-small.svg`} alt="" />
    </>
  );
}
