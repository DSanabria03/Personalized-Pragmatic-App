import { useCallback, useEffect, useState } from 'react';
import './App.css';
import { api, loadSession, loadSettings, saveSession, saveSettings } from './api';
import AddChild from './components/AddChild';
import ChildCode from './components/ChildCode';
import ChildHome from './components/ChildHome';
import ChildLogin from './components/ChildLogin';
import ChildSetup from './components/ChildSetup';
import Home from './components/Home';
import SceneExercise from './components/SceneExercise';
import SecretCollection from './components/SecretCollection';
import Settings, { previewClass } from './components/Settings';
import StoryEnd from './components/StoryEnd';
import StoryPicker from './components/StoryPicker';
import StoryWelcome from './components/StoryWelcome';
import TherapistActivities from './components/TherapistActivities';
import TherapistChild from './components/TherapistChild';
import TherapistChildren from './components/TherapistChildren';
import TherapistDashboard from './components/TherapistDashboard';
import TherapistLogin from './components/Login';
import TherapistRegister from './components/TherapistRegister';
import { getPip } from './data/pips';
import { PLAYABLE } from './data/stories';
import { LanguageContext, toLanguage } from './utils/i18n';

// The child's way through a story: Play -> "Let's play" (StoryPicker, all stories) -> welcome (Pip says hello,
// StoryWelcome) -> the story (SceneExercise) -> the end (StoryEnd). Stories that can be played are the ones with
// "ready: true" in data/stories.js. The therapist's "Preview exercise" opens the first one directly.
const FIRST_STORY = PLAYABLE[0].id;

// Which screen each button ("action") opens.
const ACTIONS = {
  go_home: 'home',
  go_login: 'login',
  go_register: 'register',
  go_child_login: 'child-login',
  go_add_child: 'add-child',
  go_child_code: 'child-code',
  go_story: 'story',
  go_settings: 'settings',
  go_dashboard: 'dashboard',
  go_children: 'children',
  go_analytics: 'child',
  go_activities: 'activities',
  go_child_home: 'child-home',
  go_child_setup: 'child-setup',
  go_play: 'play',
  go_collection: 'collection',
};

// Screens that need someone to be logged in.
const NEEDS = {
  dashboard: 'therapist', children: 'therapist', child: 'therapist', activities: 'therapist', 'add-child': 'therapist', 'child-code': 'therapist', 'child-home': 'child', 'child-setup': 'child', collection: 'child',
};


function startScreen(session) {
  if (session && session.role === 'child') return 'child-home';
  if (session && session.role === 'therapist') return 'dashboard';
  return 'home';
}

export default function App() {
  const [session, setSession] = useState(loadSession); // { token, role: 'child' | 'therapist', name, practice }
  const [settings, setSettings] = useState(loadSettings); // { language, voice, grownUpPause, reduceMotion }
  const [screen, setScreen] = useState(() => startScreen(loadSession()));
  const [previous, setPrevious] = useState('home'); // the screen Settings was opened from: "Save and play" goes back there
  const [newChild, setNewChild] = useState(null); // the child just added (for the code screen)
  const [lastResult, setLastResult] = useState(null); // results of the story just played
  const [dashboardChild, setDashboardChild] = useState(null); // the child the therapist's child page shows (none = the first one)
  const [storyBack, setStoryBack] = useState(null); // where the story goes back to (the therapist's "Preview exercise")
  const [storyKey, setStoryKey] = useState(0); // new number = start the story fresh ("Play again")
  const [storyId, setStoryId] = useState(FIRST_STORY); // the story chosen on "Let's play"
  const [breakDue, setBreakDue] = useState(false); // "Break reminder" in Settings

  // childId: the child to show on the therapist's child page ("Analytics" shows the last one seen).
  const go = (target, childId = null) => {
    if (childId !== null) setDashboardChild(childId);
    if (target === 'settings' && screen !== 'settings') setPrevious(screen);
    setScreen(target);
    window.scrollTo(0, 0);
  };

  const logout = useCallback(() => {
    api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    saveSession(null);
    setSession(null);
    setDashboardChild(null);
    setScreen('home');
  }, []);

  // Is the saved login still valid? (e.g. the code was reset by the therapist)
  // For a child it also brings their nickname and Pip from the database (they may have changed on another computer).
  useEffect(() => {
    if (!loadSession()) return;
    api('/api/me')
      .then((me) => {
        if (me.role !== 'child') return;
        setSession((current) => {
          if (!current || current.role !== 'child') return current;
          const s = { ...current, nickname: me.child.nickname, pip: me.child.pip };
          saveSession(s);
          return s;
        });
      })
      .catch((error) => {
        if (error.status === 401) logout();
      });
  }, [logout]);

  const login = (data, next) => {
    const s = data.role === 'child'
      ? { token: data.token, role: 'child', name: data.child.name, nickname: data.child.nickname, pip: data.child.pip }
      : { token: data.token, role: 'therapist', name: data.therapist.display_name, practice: data.therapist.practice };
    saveSession(s);
    setSession(s);
    go(next || startScreen(s));
  };

  // A new therapist account: back to the log-in, where the therapist enters the new email and password.
  // The backend also logs the new account in (it sends a token): that login is closed again, it isn't used.
  const afterRegister = (data) => {
    if (data && data.token) api('/api/auth/logout', { method: 'POST', token: data.token }).catch(() => {});
    go('login');
  };

  // Break reminder: after 10 or 20 minutes on the child's pages Pip suggests a little break.
  const kidScreens = ['child-home', 'play', 'welcome', 'story', 'story-done', 'collection'];
  const onKidScreen = kidScreens.includes(screen);
  useEffect(() => {
    if (settings.breakReminder === 'off' || !onKidScreen || breakDue) return undefined;
    const timer = setTimeout(() => setBreakDue(true), Number(settings.breakReminder) * 60 * 1000);
    return () => clearTimeout(timer);
  }, [settings.breakReminder, onKidScreen, breakDue]);

  const openStory = (id) => {
    setStoryId(id);
    setStoryBack(null);
    go('welcome');
  };

  const onNavigate = (action) => {
    let target = ACTIONS[action] || 'home';
    if (target === 'login' && session && session.role === 'therapist') target = 'dashboard';
    if (target === 'child-login' && session && session.role === 'child') target = 'child-home';
    if (target === 'home' && session) target = startScreen(session);
    if (target === 'story') { setStoryKey((k) => k + 1); setStoryBack(null); }
    go(target);
  };

  // "Choose your Pip": the nickname and the Pip are saved in the database (PUT /api/me/profile).
  // The session keeps a copy so the screens can show them without asking the backend again.
  const updateChildProfile = async ({ nickname, pip }) => {
    const child = await api('/api/me/profile', { method: 'PUT', body: { nickname, pip: pip || '' } });
    const s = { ...session, nickname: child.nickname, pip: child.pip };
    saveSession(s);
    setSession(s);
  };

  const updateSettings = (next) => {
    saveSettings(next);
    setSettings(next);
  };

  // Settings that change the whole app: text size, easy-to-read font, high contrast, colour-blind friendly
  // colours, calm mode and reduce motion. They are classes on the outer box (see styles/Kid.css).
  const appClass = ['app-container', previewClass(settings), settings.calmMode && 'kid-calm',
    settings.reduceMotion && 'kid-still'].filter(Boolean).join(' ');

  // Not logged in (or the wrong account) for this screen? Then show the right login.
  let shown = screen;
  if (NEEDS[screen] && (!session || session.role !== NEEDS[screen])) shown = NEEDS[screen] === 'child' ? 'child-login' : 'login';

  const childOrHome = session && session.role === 'child' ? 'child-home' : 'home';
  const afterStory = storyBack || (session && session.role === 'child' ? 'play' : childOrHome);

  // What the therapist's pages share.
  const therapistPage = { session, onNavigate, onLogout: logout, onOpenChild: (id) => go('child', id) };

  // The language chosen in Settings, for every screen (see utils/i18n.js) and for the page itself.
  const language = toLanguage(settings.language);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider value={language}>
    <div className={appClass}>
      {shown === 'home' && <Home onNavigate={onNavigate} />}
      {shown === 'login' && <TherapistLogin onNavigate={onNavigate} onLogin={(d) => login(d, 'dashboard')} />}
      {shown === 'register' && <TherapistRegister onNavigate={onNavigate} onRegistered={afterRegister} />}
      {shown === 'add-child' && (
        <AddChild onNavigate={onNavigate}
          therapistName={session && [session.name, session.practice].filter(Boolean).join(' · ')}
          onCreated={(child) => { setNewChild(child); go('child-code'); }} />
      )}
      {shown === 'child-code' && (
        <ChildCode onNavigate={onNavigate} child={newChild} onOpenProfile={() => go('child', newChild?.id ?? null)} />
      )}
      {shown === 'child-login' && <ChildLogin onNavigate={onNavigate} onLogin={(d) => login(d)} />}
      {shown === 'child-setup' && (
        <ChildSetup
          initialName={session.nickname || session.name}
          initialPip={session.pip || null}
          onNavigate={onNavigate}
          onComplete={updateChildProfile}
        />
      )}
      {shown === 'child-home' && (
        <ChildHome session={session} settings={settings} onNavigate={onNavigate} onExplore={openStory} />
      )}
      {shown === 'collection' && <SecretCollection settings={settings} onNavigate={onNavigate} />}
      {shown === 'dashboard' && <TherapistDashboard {...therapistPage} />}
      {shown === 'children' && <TherapistChildren {...therapistPage} />}
      {shown === 'child' && <TherapistChild {...therapistPage} childId={dashboardChild} />}
      {shown === 'activities' && (
        <TherapistActivities {...therapistPage}
          onPreview={() => { setStoryKey((k) => k + 1); setStoryId(FIRST_STORY); setStoryBack('activities'); go('story'); }} />
      )}
      {shown === 'settings' && (
        <Settings settings={settings} session={session} onNavigate={onNavigate} onLogout={logout}
          onSave={(next) => { updateSettings(next); go(previous); }} />
      )}
      {shown === 'play' && <StoryPicker language={settings.language} onNavigate={onNavigate} onPick={openStory} />}
      {shown === 'welcome' && (
        <StoryWelcome
          storyId={storyId}
          settings={settings}
          pipName="Pip"
          pipImage={getPip(session && session.pip)?.img}
          onNavigate={onNavigate}
          onStart={() => { setStoryKey((k) => k + 1); go('story'); }}
        />
      )}
      {shown === 'story' && (
        // All settings come from Settings and can't change during the story.
        <SceneExercise
          key={storyKey}
          storyId={storyId}
          settings={settings}
          language={settings.language}
          voice={settings.voice}
          reduceMotion={settings.reduceMotion}
          onNavigate={onNavigate}
          onExit={() => go(afterStory)}
          onFinished={(result) => { setLastResult(result); go('story-done'); }}
        />
      )}
      {shown === 'story-done' && (
        <StoryEnd result={lastResult} language={settings.language}
          loggedIn={!!(session && session.role === 'child')}
          onNavigate={(a) => (a === 'go_home' && storyBack ? go(storyBack) : onNavigate(a))} />
      )}

      {breakDue && (
        <div className="kid-break" role="dialog" aria-modal="true" aria-labelledby="break-title">
          <div className="kid-card">
            <h2 id="break-title" className="kid-h3">{settings.language === 'it' ? 'Facciamo una piccola pausa?' : 'Time for a little break?'}</h2>
            <p className="kid-muted">
              {settings.language === 'it'
                ? 'Alzati, stiracchiati e bevi un po’ d’acqua. Pip ti aspetta qui!'
                : 'Stand up, stretch and have some water. Pip will wait for you here!'}
            </p>
            <button type="button" className="kid-button" onClick={() => setBreakDue(false)}>
              {settings.language === 'it' ? 'Sono pronto!' : "I'm ready!"}
            </button>
          </div>
        </div>
      )}
    </div>
    </LanguageContext.Provider>
  );
}
