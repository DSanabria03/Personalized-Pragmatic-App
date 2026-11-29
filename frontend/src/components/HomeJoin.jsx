import HomeScreen from './HomeScreen';
import TeamIllustration from './TeamIllustration';
import { useText } from '../utils/i18n';
import { useRevealOnce } from '../utils/useRevealOnce';
import '../styles/HomeJoin.css';

const ASSETS = '/resources/home/join';

// Third and last screen of Home.
const TEXT = {
  en: { label: 'Join us', title: ['JOIN US,', 'LET’S', 'EXPLORE!'] },
  it: { label: 'Unisciti a noi', title: ['UNISCITI,', 'ANDIAMO A', 'ESPLORARE!'] },
};

export default function HomeJoin() {
  const t = useText(TEXT);
  const [titleRef, titleShown] = useRevealOnce(0.3);

  return (
    <HomeScreen className="join-screen" label={t.label}>
      <div className="home-stage-top">
        <img className="join-dots" src={`${ASSETS}/dots.svg`} alt="" />
      </div>

      <div className="home-stage">
        <img className="join-circle" src={`${ASSETS}/circle.svg`} alt="" />
        {/* The space after the comma is in the design and shifts that line to the left */}
        <h2 ref={titleRef} className={`join-title home-fade${titleShown ? ' is-shown' : ''}`} style={{ '--title-scale': Math.min(1, 9 / Math.max(...t.title.map((line) => line.length))) }}>{t.title[0]}{'\u00a0'}<br />{t.title[1]}{' '}<br />{t.title[2]}</h2>
        <TeamIllustration />
      </div>
    </HomeScreen>
  );
}
