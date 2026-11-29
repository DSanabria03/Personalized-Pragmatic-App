import { useState } from 'react';
import { api } from '../api';
import AuthLayout from './AuthLayout';
import PadlockArt from './PadlockArt';
import '../styles/Login.css';
import { useText } from '../utils/i18n';

const TEXT = {
  en: {
    eyebrow: 'Welcome back', subtitle: 'Log in to your therapist account.', offline: 'Could not connect to the server. Is the backend running?',
    email: 'Work email', password: 'Password', passwordPlaceholder: 'Enter your password', show: 'Show', hide: 'Hide',
    forgot: 'Forgot password?', notYet: 'Not available yet in this prototype.', submit: 'Log in', busy: 'Logging in…',
    register: 'New to Pip? Create a therapist account', playTitle: 'Here to play?',
    playText: 'Use the code from your therapist instead',
  },
  it: {
    eyebrow: 'Bentornato', subtitle: 'Accedi al tuo account da terapista.', offline: 'Impossibile collegarsi al server. Il backend è avviato?',
    email: 'Email di lavoro', password: 'Password', passwordPlaceholder: 'Inserisci la password', show: 'Mostra', hide: 'Nascondi',
    forgot: 'Password dimenticata?', notYet: 'Non ancora disponibile in questo prototipo.', submit: 'Accedi', busy: 'Accesso…',
    register: 'Nuovo su Pip? Crea un account da terapista', playTitle: 'Sei qui per giocare?',
    playText: 'Usa invece il codice del tuo terapista',
  },
};

export default function TherapistLogin({ onNavigate, onLogin }) {
  const t = useText(TEXT);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    setBusy(true);
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      onLogin(data); // -> the therapist's dashboard
    } catch (err) {
      setError(err.status ? err.message : t.offline);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout name="login" art={<PadlockArt panel="/resources/login/panel.jpg" />} onNavigate={onNavigate}>
      <p className="auth-eyebrow">{t.eyebrow}</p>
      <p className="auth-subtitle">{t.subtitle}</p>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <form onSubmit={handleLogin}>
        <label className="auth-label login-label--email" htmlFor="login-email">{t.email}</label>
        <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="you@practice.com" required className="auth-input login-input--email" />

        <label className="auth-label login-label--password" htmlFor="login-password">{t.password}</label>
        <input id="login-password" type={showPassword ? 'text' : 'password'} value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t.passwordPlaceholder} required className="auth-input login-input--password" />
        <button type="button" className="login-show" onClick={() => setShowPassword((v) => !v)}>
          {showPassword ? t.hide : t.show}
        </button>
        <a href="#forgot" className="login-forgot"
          onClick={(e) => { e.preventDefault(); alert(t.notYet); }}>
          {t.forgot}
        </a>

        <button type="submit" className="auth-submit" disabled={busy}>{busy ? t.busy : t.submit}</button>
      </form>

      <button type="button" className="login-register" onClick={() => onNavigate('go_register')}>
        {t.register}
      </button>

      <button type="button" className="login-play" onClick={() => onNavigate('go_child_login')}>
        <span className="login-play-title">{t.playTitle}</span>
        <span className="login-play-text">{t.playText}{'\u00a0 '}<span className="login-play-arrow" aria-hidden="true">→</span>
        </span>
      </button>
    </AuthLayout>
  );
}
