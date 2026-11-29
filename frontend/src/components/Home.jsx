import { useLayoutEffect } from 'react';
import ExplorersIllustration from './ExplorersIllustration';
import HomeJoin from './HomeJoin';
import HomeScreen from './HomeScreen';
import HomeStory from './HomeStory';
import PageHeader from './PageHeader';
import { useText } from '../utils/i18n';
import { useRevealOnce } from '../utils/useRevealOnce';
import '../styles/Home.css';

// A title line longer than the English one ("EXPLORER!", 9 letters) gets a smaller font, so it stays on screen.
const fitTo = (lines, letters) => Math.min(1, letters / Math.max(...lines.map((line) => line.length)));

const TEXT = {
  en: { myPip: 'My Pip', login: 'Log-in', welcome: 'Welcome', title: ['HI,', 'EXPLORER!'] },
  it: { myPip: 'Il mio Pip', login: 'Accedi', welcome: 'Benvenuto', title: ['CIAO,', 'ESPLORATORE!'] },
};

export default function Home({ onNavigate }) {
  const t = useText(TEXT);
  const [titleRef, titleShown] = useRevealOnce(0.25);

  // "Log-in" opens the therapist login (or the dashboard if already logged in),
  // "My Pip" opens the child login (or the child's home if already logged in).

  // Home is longer than the window: without this, logging out from a scrolled screen would open it halfway down.
  // Keep the braces: scrollTo returns a Promise in recent browsers, and an effect must not return one.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="home">
      <PageHeader onNavigate={onNavigate}>
        <div className="home-account">
          <button type="button" className="page-link" onClick={() => onNavigate('go_child_login')}>{t.myPip}</button>
          <button type="button" className="home-login" onClick={() => onNavigate('go_login')}>{t.login}</button>
        </div>
      </PageHeader>

      <main className="home-main">
        <HomeScreen className="hero-screen" label={t.welcome}>
          <div className="home-stage">
            <img className="home-circle" src="/resources/home/circle.svg" alt="" />
            <h1 ref={titleRef} className={`home-title home-fade${titleShown ? ' is-shown' : ''}`} style={{ '--title-scale': fitTo(t.title, 9) }}>{t.title[0]}{' '}<br />{t.title[1]}</h1>
            <img className="home-dots" src="/resources/home/dots.png" alt="" />
            <ExplorersIllustration />
          </div>
        </HomeScreen>
        <HomeStory />
        <HomeJoin />
      </main>
    </div>
  );
}
