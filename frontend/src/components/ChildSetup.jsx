import { useEffect, useState } from 'react';
import { api } from '../api';
import { PIPS } from '../data/pips';
import AuthLayout from './AuthLayout';
import DiscoveryArt from './DiscoveryArt';
import '../styles/ChildSetup.css';
import { useText } from '../utils/i18n';

const TEXT = {
  en: {
    offline: 'Could not connect to the server. Is the backend running?', eyebrow: 'Your first little step',
    subtitle: 'Your therapist has set things up. Now make it yours.', connected: (who) => `Connected with ${who}`,
    name: 'What should Pip call you?', title: 'Choose your Pip', pipsText: 'A friend to discover the world with.',
    busy: 'Saving…', submit: 'Let’s start exploring',
  },
  it: {
    offline: 'Impossibile collegarsi al server. Il backend è avviato?', eyebrow: 'Il tuo primo piccolo passo',
    subtitle: 'Il tuo terapista ha preparato tutto. Ora rendilo tuo.', connected: (who) => `Collegato con ${who}`,
    name: 'Come vuoi che ti chiami Pip?', title: 'Scegli il tuo Pip', pipsText: 'Un amico con cui scoprire il mondo.',
    busy: 'Salvataggio…', submit: 'Iniziamo a esplorare',
  },
};

export default function ChildSetup({ onNavigate, onComplete, initialName = 'Dan', initialPip = null }) {
  const t = useText(TEXT);
  const [nickname, setNickname] = useState(initialName);
  const [selectedPip, setSelectedPip] = useState(initialPip);
  const [pops, setPops] = useState(0); // a new number replays the little jump of the Pip just chosen
  const [therapist, setTherapist] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/api/me')
      .then((me) => setTherapist(me.therapist))
      .catch(() => {}); // only a label: the child can still choose their Pip without it
  }, []);

  const choosePip = (id) => {
    setSelectedPip(id);
    setPops((n) => n + 1);
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onComplete({ nickname, pip: selectedPip }); // saved in the database
      onNavigate('go_child_home');
    } catch (err) {
      setError(err.status ? err.message : t.offline);
      setBusy(false);
    }
  };

  const connectedWith = therapist && [therapist.display_name, therapist.practice].filter(Boolean).join(' · ');

  return (
    <AuthLayout name="child-setup" art={<DiscoveryArt />} onNavigate={onNavigate}>
      <p className="auth-eyebrow">{t.eyebrow}</p>
      <p className="auth-subtitle">{t.subtitle}</p>

      {error && <p className="auth-error" role="alert">{error}</p>}

      {connectedWith && (
        <p className="child-setup-therapist" title={t.connected(connectedWith)}>{t.connected(connectedWith)}</p>
      )}

      <form onSubmit={handleStart}>
        <label className="auth-label child-setup-label" htmlFor="child-setup-name">{t.name}</label>
        <input id="child-setup-name" className="auth-input child-setup-input" value={nickname}
          onChange={(e) => setNickname(e.target.value)} placeholder="Dan" required />

        <h2 className="child-setup-title" id="child-setup-title">{t.title}</h2>
        <p className="child-setup-subtitle">{t.pipsText}</p>

        <div className="child-setup-pips" role="group" aria-labelledby="child-setup-title">
          {PIPS.map((pip, index) => {
            const isSelected = pip.id === selectedPip;
            return (
              <button
                key={pip.id}
                type="button"
                className={`child-setup-pip ${isSelected ? 'is-selected' : ''}`}
                style={{ '--i': index }}
                onClick={() => choosePip(pip.id)}
                aria-pressed={isSelected}
                aria-label={`Pip ${index + 1}`}
              >
                {/* A new key restarts the jump: only after a click, not when the page opens */}
                <span key={isSelected ? pops : 'still'} className={`child-setup-pip-face ${isSelected && pops ? 'is-popping' : ''}`}>
                  <img src={pip.img} alt="" />
                </span>
              </button>
            );
          })}
        </div>

        <button type="submit" className="auth-submit child-setup-submit" disabled={busy}>
          {busy ? t.busy : t.submit}
        </button>
      </form>
    </AuthLayout>
  );
}
