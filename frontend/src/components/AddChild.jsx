import { useState } from 'react';
import { api } from '../api';
import AuthLayout from './AuthLayout';
import QuestArt from './QuestArt';
import '../styles/AddChild.css';
import { useText } from '../utils/i18n';

const TEXT = {
  en: {
    eyebrow: 'Your practice · Add a child', subtitle: 'Register a child to create their profile and login code.',
    offline: 'Could not connect to the server. Is the backend running?', name: 'First name or nickname', age: 'Age', agePlaceholder: '8 years',
    nameHint: 'This is the name they’ll see in Pip.', email: 'Parent or guardian email (optional)',
    emailHint: 'For sharing the login details. Not needed for the child to log in.',
    therapist: 'Assigned therapist', you: 'You',
    permission: ['I confirm I have parent or guardian permission to create', 'and manage this child’s account.'],
    submit: 'Create child profile & login code', busy: 'Creating…', cancel: 'Cancel and return to children',
  },
  it: {
    eyebrow: 'Il tuo studio · Aggiungi un bambino', subtitle: 'Registra un bambino per creare il suo profilo e il codice di accesso.',
    offline: 'Impossibile collegarsi al server. Il backend è avviato?', name: 'Nome o soprannome', age: 'Età', agePlaceholder: '8 anni',
    nameHint: 'È il nome che vedrà in Pip.', email: 'Email del genitore o tutore (facoltativa)',
    emailHint: 'Per condividere i dati di accesso. Non serve al bambino per entrare.',
    therapist: 'Terapista assegnato', you: 'Tu',
    permission: ['Confermo di avere il permesso del genitore o tutore per creare', 'e gestire l’account di questo bambino.'],
    submit: 'Crea profilo e codice di accesso', busy: 'Creazione…', cancel: 'Annulla e torna ai bambini',
  },
};

export default function AddChild({ onNavigate, therapistName, onCreated }) {
  const t = useText(TEXT);
  const [childForm, setChildForm] = useState({ name: '', age: '', parentEmail: '', acceptedPermission: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const child = await api('/api/children', {
        method: 'POST',
        body: { name: childForm.name, age: childForm.age, parent_email: childForm.parentEmail },
      });
      onCreated(child); // -> shows the new login code
    } catch (err) {
      setError(err.status ? err.message : t.offline);
    } finally {
      setBusy(false);
    }
  };

  const handleChildFormChange = (event) => {
    const { name, value, checked, type } = event.target;
    setChildForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  return (
    <AuthLayout name="add-child" art={<QuestArt />} onNavigate={onNavigate}>
      <p className="auth-eyebrow">{t.eyebrow}</p>
      <p className="auth-subtitle">{t.subtitle}</p>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <form onSubmit={handleSubmit}>
        <label className="auth-label add-child-label-name" htmlFor="add-child-name">{t.name}</label>
        <input id="add-child-name" className="auth-input add-child-input-name" name="name"
          value={childForm.name} onChange={handleChildFormChange} placeholder="Dan" required
          aria-describedby="add-child-name-hint" />

        <label className="auth-label add-child-label-age" htmlFor="add-child-age">{t.age}</label>
        <input id="add-child-age" className="auth-input add-child-input-age" name="age"
          value={childForm.age} onChange={handleChildFormChange} placeholder={t.agePlaceholder} required />
        <p id="add-child-name-hint" className="add-child-hint add-child-hint-name">{t.nameHint}</p>

        <label className="auth-label add-child-label-email" htmlFor="add-child-email">{t.email}</label>
        <input id="add-child-email" className="auth-input add-child-input-email" type="email" name="parentEmail"
          value={childForm.parentEmail} onChange={handleChildFormChange} placeholder="parent@example.com"
          aria-describedby="add-child-email-hint" />
        <p id="add-child-email-hint" className="add-child-hint add-child-hint-email">
          {t.emailHint}
        </p>

        <div className="add-child-therapist">
          <span className="add-child-therapist-title">{t.therapist}</span>
          <span className="add-child-therapist-name" title={therapistName || t.you}>{therapistName || t.you}</span>
        </div>

        <input id="add-child-permission" className="auth-checkbox add-child-checkbox" type="checkbox" name="acceptedPermission"
          checked={childForm.acceptedPermission} onChange={handleChildFormChange} required />
        <label className="add-child-permission" htmlFor="add-child-permission">
          {t.permission[0]}{' '}<br />{t.permission[1]}
        </label>

        <button type="submit" className="auth-submit add-child-submit" disabled={busy}>
          {busy ? t.busy : t.submit}
        </button>
      </form>

      <button type="button" className="add-child-cancel" onClick={() => onNavigate('go_dashboard')}>
        {t.cancel}
      </button>
    </AuthLayout>
  );
}
