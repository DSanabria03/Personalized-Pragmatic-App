import { useState } from 'react';
import { api } from '../api';
import AuthLayout from './AuthLayout';
import PadlockArt from './PadlockArt';
import '../styles/TherapistRegister.css';
import { useText } from '../utils/i18n';

const TEXT = {
  en: {
    eyebrow: 'Step 1 of 2 · Your practice', subtitle: 'Set up your professional profile', offline: 'Could not connect to the server. Is the backend running?',
    fullName: 'Full name', displayName: 'Display name', role: 'Professional role',
    rolePlaceholder: 'Speech and language therapist', practice: 'Practice or organisation', email: 'Work email',
    number: 'Professional registration number', numberPlaceholder: 'Enter your registration number',
    password: 'Password', passwordPlaceholder: 'Create a password',
    passwordHint: 'Use at least 12 characters, including a number.',
    terms: 'I agree to the Terms of use and Privacy policy.', submit: 'Create account', busy: 'Creating account…',
    back: 'Already have an account? Log in',
  },
  it: {
    eyebrow: 'Passo 1 di 2 · Il tuo studio', subtitle: 'Crea il tuo profilo professionale', offline: 'Impossibile collegarsi al server. Il backend è avviato?',
    fullName: 'Nome e cognome', displayName: 'Nome visualizzato', role: 'Ruolo professionale',
    rolePlaceholder: 'Logopedista', practice: 'Studio o organizzazione', email: 'Email di lavoro',
    number: 'Numero di iscrizione all’albo', numberPlaceholder: 'Inserisci il numero di iscrizione',
    password: 'Password', passwordPlaceholder: 'Crea una password',
    passwordHint: 'Usa almeno 12 caratteri, con almeno un numero.',
    terms: 'Accetto i Termini d’uso e l’Informativa sulla privacy.', submit: 'Crea account', busy: 'Creazione account…',
    back: 'Hai già un account? Accedi',
  },
};

export default function TherapistRegister({ onNavigate, onRegistered }) {
  const t = useText(TEXT);
  const [registration, setRegistration] = useState({
    fullName: '', professionalRole: '', practice: '', registrationNumber: '', displayName: '', email: '', password: '', acceptedTerms: false,
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRegistrationChange = (event) => {
    const { name, value, checked, type } = event.target;
    setRegistration((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: registration.fullName,
          display_name: registration.displayName,
          role: registration.professionalRole,
          practice: registration.practice,
          registration_number: registration.registrationNumber,
          email: registration.email,
          password: registration.password,
        },
      });
      onRegistered(data); // account created -> back to the log-in
    } catch (err) {
      setError(err.status ? err.message : t.offline);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout name="signup" art={<PadlockArt />} onNavigate={onNavigate}>
      <p className="auth-eyebrow">{t.eyebrow}</p>
      <p className="auth-subtitle">{t.subtitle}</p>

      {error && <p className="auth-error" role="alert">{error}</p>}

      {/* Same order as the design, row by row, so the Tab key follows it */}
      <form onSubmit={handleSubmit}>
        <label className="auth-label signup-left signup-label-1" htmlFor="signup-full-name">{t.fullName}</label>
        <input id="signup-full-name" className="auth-input signup-left signup-input-1" name="fullName"
          value={registration.fullName} onChange={handleRegistrationChange} placeholder="Dr. Emma" required />

        <label className="auth-label signup-right signup-label-1" htmlFor="signup-display-name">{t.displayName}</label>
        <input id="signup-display-name" className="auth-input signup-right signup-input-1" name="displayName"
          value={registration.displayName} onChange={handleRegistrationChange} placeholder="Dr. Emma" required />

        <label className="auth-label signup-left signup-label-2" htmlFor="signup-role">{t.role}</label>
        <input id="signup-role" className="auth-input signup-left signup-input-2" name="professionalRole"
          value={registration.professionalRole} onChange={handleRegistrationChange} placeholder={t.rolePlaceholder} required />

        <label className="auth-label signup-right signup-label-2" htmlFor="signup-practice">{t.practice}</label>
        <input id="signup-practice" className="auth-input signup-right signup-input-2" name="practice"
          value={registration.practice} onChange={handleRegistrationChange} placeholder="Little Steps Therapy" required />

        <label className="auth-label signup-left signup-label-3" htmlFor="signup-email">{t.email}</label>
        <input id="signup-email" className="auth-input signup-left signup-input-3" type="email" name="email"
          value={registration.email} onChange={handleRegistrationChange} placeholder="emma@littlesteps.com" required />

        <label className="auth-label signup-right signup-label-3" htmlFor="signup-number">{t.number}</label>
        <input id="signup-number" className="auth-input signup-right signup-input-3" name="registrationNumber"
          value={registration.registrationNumber} onChange={handleRegistrationChange} placeholder={t.numberPlaceholder} />

        <label className="auth-label signup-left signup-label-4" htmlFor="signup-password">{t.password}</label>
        <input id="signup-password" className="auth-input signup-wide signup-input-4" type="password" name="password"
          value={registration.password} onChange={handleRegistrationChange} placeholder={t.passwordPlaceholder}
          minLength={12} required aria-describedby="signup-password-hint" />
        <p id="signup-password-hint" className="signup-hint">{t.passwordHint}</p>

        <input id="signup-terms" className="auth-checkbox signup-checkbox" type="checkbox" name="acceptedTerms"
          checked={registration.acceptedTerms} onChange={handleRegistrationChange} required />
        <label className="signup-terms" htmlFor="signup-terms">{t.terms}</label>

        <button type="submit" className="auth-submit signup-submit" disabled={isSubmitting}>
          {isSubmitting ? t.busy : t.submit}
        </button>
      </form>

      {/* Not in the design: kept so people can still go back to the log-in */}
      <button type="button" className="signup-back" onClick={() => onNavigate('go_login')}>
        {t.back}
      </button>
    </AuthLayout>
  );
}
