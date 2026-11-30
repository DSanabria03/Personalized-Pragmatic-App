import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../api';
import KidHeader from './KidHeader';
import '../styles/Kid.css';

// Settings (Figma "Child · Settings · New design"). Four groups: language and sound, calm and focus,
// seeing and reading, for grown-ups. Changes are tried out here and kept with "Save" (back to the page Settings was opened from).
// With "Grown-up lock" on, a child first holds the lock button for 3 seconds (so nothing changes by accident);
// a logged-in therapist never needs to.
const TEXT = {
  en: {
    title: 'Settings',
    intro: 'Choose how Pip looks, sounds and helps you. A grown-up can help you too!',
    sound: 'Language and sound', soundSub: 'How Pip talks to you.',
    language: 'Language', languageSub: 'Stories and Pip in your language.',
    voice: 'Pip’s voice', voiceSub: 'Pip reads everything out loud.',
    speed: 'Voice speed', speedSub: 'Slower is easier to follow.', slow: 'Slow', normal: 'Normal',
    highlight: 'Highlight words', highlightSub: 'Words light up while Pip reads them.',
    effects: 'Sound effects', effectsSub: 'Little sounds when you find a secret message.',
    calm: 'Calm and focus', calmSub: 'Make the screen quieter when you need it.',
    motion: 'Reduce motion', motionSub: 'Characters stand still instead of moving.',
    calmMode: 'Calm mode', calmModeSub: 'Softer colours and fewer decorations during stories.',
    breaks: 'Break reminder', breaksSub: 'Pip reminds you to take a little break.', off: 'Off', min: (n) => `${n} min`,
    seeing: 'Seeing and reading', seeingSub: 'Make text and colours easier for you.',
    textSize: 'Text size',
    font: 'Easy-to-read font', fontSub: 'A clearer font with more space between letters.',
    contrast: 'High contrast', contrastSub: 'Darker text and stronger outlines.',
    colour: 'Colour-blind friendly', colourSub: 'Uses colours that are easy to tell apart. Pip always shows symbols and words too, never only colours.',
    preview: 'PREVIEW', previewSays: 'Alex says:', previewQuote: ' “That ball looks fun!”', reading: 'Pip is reading:', word: 'ball',
    grown: 'For grown-ups', grownSub: 'Settings for parents and therapists.',
    pause: 'Pause for the grown-up', pauseSub: 'After the first try, the game waits so you can talk about it together.',
    lock: 'Grown-up lock', lockSub: 'Hold the button for 3 seconds to change settings, so nothing changes by accident.',
    locked: 'Settings are locked', hold: 'Hold for 3 seconds to change', unlocked: 'Unlocked',
    reset: 'Back to default', save: 'Save',
    playingAs: (n) => `Playing as ${n}`, therapist: (n) => `Logged in as ${n}`, logout: 'Log out',
    on: 'On', offWord: 'Off',
  },
  it: {
    title: 'Impostazioni',
    intro: 'Scegli come Pip si vede, si sente e ti aiuta. Anche un adulto può aiutarti!',
    sound: 'Lingua e suono', soundSub: 'Come ti parla Pip.',
    language: 'Lingua', languageSub: 'Le storie e Pip nella tua lingua.',
    voice: 'La voce di Pip', voiceSub: 'Pip legge tutto ad alta voce.',
    speed: 'Velocità della voce', speedSub: 'Più lenta è più facile da seguire.', slow: 'Lenta', normal: 'Normale',
    highlight: 'Evidenzia le parole', highlightSub: 'Le parole si illuminano mentre Pip le legge.',
    effects: 'Effetti sonori', effectsSub: 'Piccoli suoni quando trovi un messaggio segreto.',
    calm: 'Calma e concentrazione', calmSub: 'Rendi lo schermo più tranquillo quando ti serve.',
    motion: 'Riduci il movimento', motionSub: 'I personaggi restano fermi invece di muoversi.',
    calmMode: 'Modalità calma', calmModeSub: 'Colori più morbidi e meno decorazioni durante le storie.',
    breaks: 'Promemoria pausa', breaksSub: 'Pip ti ricorda di fare una piccola pausa.', off: 'No', min: (n) => `${n} min`,
    seeing: 'Vedere e leggere', seeingSub: 'Rendi testi e colori più facili per te.',
    textSize: 'Grandezza del testo',
    font: 'Carattere facile da leggere', fontSub: 'Un carattere più chiaro con più spazio tra le lettere.',
    contrast: 'Contrasto alto', contrastSub: 'Testo più scuro e contorni più forti.',
    colour: 'Adatto al daltonismo', colourSub: 'Usa colori facili da distinguere. Pip mostra sempre anche simboli e parole, mai solo colori.',
    preview: 'ANTEPRIMA', previewSays: 'Alex dice:', previewQuote: ' “Quella palla sembra divertente!”', reading: 'Pip sta leggendo:', word: 'palla',
    grown: 'Per gli adulti', grownSub: 'Impostazioni per genitori e terapisti.',
    pause: "Pausa per l'adulto", pauseSub: 'Dopo il primo tentativo, il gioco aspetta così potete parlarne insieme.',
    lock: 'Blocco per adulti', lockSub: 'Tieni premuto il pulsante per 3 secondi per cambiare le impostazioni, così niente cambia per sbaglio.',
    locked: 'Le impostazioni sono bloccate', hold: 'Tieni premuto 3 secondi per cambiare', unlocked: 'Sbloccato',
    reset: 'Valori iniziali', save: 'Salva',
    playingAs: (n) => `Giochi come ${n}`, therapist: (n) => `Accesso come ${n}`, logout: 'Esci',
    on: 'Sì', offWord: 'No',
  },
};

function Toggle({ on, onChange, label, disabled, t }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      className={`kid-toggle${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}>
      <i />
      <span className="kid-sr">{on ? t.on : t.offWord}</span>
    </button>
  );
}

function Choice({ value, options, onChange, label, disabled }) {
  return (
    <div className="kid-choice" role="radiogroup" aria-label={label}>
      {options.map(([v, text, style]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} disabled={disabled}
          className={value === v ? 'is-on' : ''} style={style} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Row({ title, sub, children }) {
  return (
    <div className="set-row">
      <div>
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </div>
      {children}
    </div>
  );
}

export default function Settings({ settings, session, onSave, onNavigate, onLogout }) {
  const [draft, setDraft] = useState(settings);
  const lang = draft.language === 'it' ? 'it' : 'en';
  const t = TEXT[lang];
  const needsUnlock = settings.grownUpLock && !(session && session.role === 'therapist');
  const [unlocked, setUnlocked] = useState(!needsUnlock);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef(null);
  const locked = !unlocked;

  useEffect(() => {
    window.scrollTo(0, 0);
    return () => clearTimeout(holdTimer.current);
  }, []);

  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));

  const startHold = () => {
    if (unlocked) return;
    setHolding(true);
    holdTimer.current = setTimeout(() => {
      setUnlocked(true);
      setHolding(false);
    }, 3000);
  };
  const endHold = () => {
    clearTimeout(holdTimer.current);
    setHolding(false);
  };

  const who = session
    ? session.role === 'therapist' ? t.therapist(session.name) : t.playingAs(session.nickname || session.name)
    : null;

  return (
    <div className="kid kid-settings">
      <KidHeader onNavigate={onNavigate} language={lang} active="settings" />
      <main className="kid-main">
        <div className="set-head">
          <div>
            <h1 className="kid-h1">{t.title}</h1>
            <p className="kid-lead">{t.intro}</p>
          </div>
          {needsUnlock && (
            <button type="button" className={`set-lock${holding ? ' is-holding' : ''}${unlocked ? ' is-open' : ''}`}
              onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold}
              onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(); }}
              onKeyUp={endHold} aria-label={unlocked ? t.unlocked : t.hold}>
              <span className="set-lock-icon" aria-hidden="true">{unlocked ? '🔓' : '🔒'}</span>
              <span>
                <b>{unlocked ? t.unlocked : t.locked}</b>
                {!unlocked && <small>{t.hold}</small>}
              </span>
              <i className="set-lock-fill" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="set-grid">
          <div className="set-col">
            <section className="kid-card set-card">
              <h2 className="kid-h3"><i className="set-dot" style={{ background: '#3423c7' }} />{t.sound}</h2>
              <p className="kid-muted">{t.soundSub}</p>
              <Row title={t.language} sub={t.languageSub}>
                <Choice label={t.language} value={draft.language} onChange={set('language')} disabled={locked}
                  options={[['en', 'English'], ['it', 'Italiano']]} />
              </Row>
              <Row title={t.voice} sub={t.voiceSub}>
                <Toggle on={draft.voice} onChange={set('voice')} label={t.voice} disabled={locked} t={t} />
              </Row>
              <Row title={t.speed} sub={t.speedSub}>
                <Choice label={t.speed} value={draft.voiceSpeed} onChange={set('voiceSpeed')} disabled={locked}
                  options={[['slow', t.slow], ['normal', t.normal]]} />
              </Row>
              <Row title={t.highlight} sub={t.highlightSub}>
                <Toggle on={draft.highlightWords} onChange={set('highlightWords')} label={t.highlight} disabled={locked} t={t} />
              </Row>
              <Row title={t.effects} sub={t.effectsSub}>
                <Toggle on={draft.soundEffects} onChange={set('soundEffects')} label={t.effects} disabled={locked} t={t} />
              </Row>
            </section>

            <section className="kid-card set-card">
              <h2 className="kid-h3"><i className="set-dot" style={{ background: '#766cff' }} />{t.calm}</h2>
              <p className="kid-muted">{t.calmSub}</p>
              <Row title={t.motion} sub={t.motionSub}>
                <Toggle on={draft.reduceMotion} onChange={set('reduceMotion')} label={t.motion} disabled={locked} t={t} />
              </Row>
              <Row title={t.calmMode} sub={t.calmModeSub}>
                <Toggle on={draft.calmMode} onChange={set('calmMode')} label={t.calmMode} disabled={locked} t={t} />
              </Row>
              <Row title={t.breaks} sub={t.breaksSub}>
                <Choice label={t.breaks} value={draft.breakReminder} onChange={set('breakReminder')} disabled={locked}
                  options={[['off', t.off], ['10', t.min(10)], ['20', t.min(20)]]} />
              </Row>
            </section>
          </div>

          <div className="set-col">
            <section className="kid-card set-card">
              <h2 className="kid-h3"><i className="set-dot" style={{ background: '#ff6498' }} />{t.seeing}</h2>
              <p className="kid-muted">{t.seeingSub}</p>
              <Row title={t.textSize}>
                <Choice label={t.textSize} value={draft.textSize} onChange={set('textSize')} disabled={locked}
                  options={[['s', 'A', { fontSize: 14 }], ['m', 'A', { fontSize: 18 }], ['l', 'A', { fontSize: 22 }]]} />
              </Row>
              <Row title={t.font} sub={t.fontSub}>
                <Toggle on={draft.easyFont} onChange={set('easyFont')} label={t.font} disabled={locked} t={t} />
              </Row>
              <Row title={t.contrast} sub={t.contrastSub}>
                <Toggle on={draft.highContrast} onChange={set('highContrast')} label={t.contrast} disabled={locked} t={t} />
              </Row>
              <Row title={t.colour} sub={t.colourSub}>
                <Toggle on={draft.colourBlind} onChange={set('colourBlind')} label={t.colour} disabled={locked} t={t} />
              </Row>
              <div className={`set-preview ${previewClass(draft)}`}>
                <span className="kid-kicker kid-kicker-muted">{t.preview}</span>
                <p>{t.previewSays}<span>{t.previewQuote}</span></p>
                <div>
                  <span className="kid-muted">{t.reading}</span>
                  <mark className={draft.highlightWords ? '' : 'is-off'}>{t.word}</mark>
                </div>
              </div>
            </section>

            <section className="kid-card set-card">
              <h2 className="kid-h3"><i className="set-dot" style={{ background: '#b6b2ff' }} />{t.grown}</h2>
              <p className="kid-muted">{t.grownSub}</p>
              <Row title={t.pause} sub={t.pauseSub}>
                <Toggle on={draft.grownUpPause} onChange={set('grownUpPause')} label={t.pause} disabled={locked} t={t} />
              </Row>
              <Row title={t.lock} sub={t.lockSub}>
                <Toggle on={draft.grownUpLock} onChange={set('grownUpLock')} label={t.lock} disabled={locked} t={t} />
              </Row>
            </section>
          </div>
        </div>

        <div className="set-actions">
          {who && (
            <span className="set-who">
              {who} · <button type="button" className="kid-link" onClick={onLogout}>{t.logout}</button>
            </span>
          )}
          <button type="button" className="kid-button-outline" disabled={locked}
            onClick={() => setDraft({ ...DEFAULT_SETTINGS, language: draft.language })}>
            {t.reset}
          </button>
          <button type="button" className="kid-button" disabled={locked} onClick={() => onSave(draft)}>
            {t.save} <span aria-hidden="true">→</span>
          </button>
        </div>
      </main>
    </div>
  );
}

// The preview box shows the chosen text size, font, contrast and colours right away.
export function previewClass(s) {
  return [`kid-text-${s.textSize || 'm'}`, s.easyFont && 'kid-easy-font', s.highContrast && 'kid-contrast',
    s.colourBlind && 'kid-cb'].filter(Boolean).join(' ');
}
