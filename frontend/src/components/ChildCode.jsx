import { useState } from 'react';
import AuthLayout from './AuthLayout';
import QuestArt from './QuestArt';
import '../styles/ChildCode.css';
import { useText } from '../utils/i18n';

// A line with the child's name in it: if the name is very long, only the name gets cut ("...").
function NameLine({ className = '', before = '', name, after = '' }) {
  return (
    <span className={`new-code-line ${className}`}>
      {before && <span>{before}</span>}
      <span className="new-code-name" title={name}>{name}</span>
      {after && <span>{after}</span>}
    </span>
  );
}

const TEXT = {
  en: {
    child: 'The child', copyPrompt: 'Copy this code:', eyebrow: 'Child registered',
    share: ['Share this login code with ', ' and their grown-up.'], codeTitle: (name) => ['', `${name.toUpperCase()}`, '’S LOGIN CODE'],
    help: 'Enter this code on the child login screen.', copied: 'Copied ✓', copy: 'Copy login code',
    download: 'Download login card', safe: 'Keep this code safe.', reset: ['Need a new one? Reset it from ', '’s profile.'],
    stops: 'The previous code will stop working.', profile: ['Go to ', '’s profile'],
  },
  it: {
    child: 'Il bambino', copyPrompt: 'Copia questo codice:', eyebrow: 'Bambino registrato',
    share: ['Condividi questo codice di accesso con ', ' e con un adulto.'], codeTitle: (name) => ['CODICE DI ACCESSO DI ', `${name.toUpperCase()}`, ''],
    help: 'Inserisci questo codice nella schermata di accesso dei bambini.', copied: 'Copiato ✓', copy: 'Copia il codice',
    download: 'Scarica la scheda di accesso', safe: 'Conserva questo codice al sicuro.', reset: ['Serve un nuovo codice? Rigeneralo dal profilo di ', '.'],
    stops: 'Il codice precedente smetterà di funzionare.', profile: ['Vai al profilo di ', ''],
  },
};

export default function ChildCode({ onNavigate, onOpenProfile, child }) {
  const t = useText(TEXT);
  const name = child ? child.name : t.child;
  const [titleBefore, titleName, titleAfter] = t.codeTitle(name);
  const code = child ? child.code : '------';
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t.copyPrompt, code);
    }
  };
  return (
    <AuthLayout name="new-code" art={<QuestArt />} onNavigate={onNavigate}>
      <p className="auth-eyebrow">{t.eyebrow}</p>
      <p className="auth-subtitle new-code-subtitle">
        <NameLine before={t.share[0]} name={name} after={t.share[1]} />
      </p>

      <div className="new-code-box">
        <p className="new-code-title"><NameLine before={titleBefore} name={titleName} after={titleAfter} /></p>
        <p className="new-code-value">{code}</p>
        <p className="new-code-help">{t.help}</p>
      </div>

      <button type="button" className="auth-submit new-code-copy" onClick={copy}>
        {copied ? t.copied : t.copy}
      </button>
      {/* Opens the browser's print window, where it can be saved as a PDF */}
      <button type="button" className="new-code-download" onClick={() => window.print()}>{t.download}</button>

      <div className="new-code-note">
        <p className="new-code-note-title">{t.safe}</p>
        <p className="new-code-note-text">
          <NameLine before={t.reset[0]} name={name} after={t.reset[1]} />
          {t.stops}
        </p>
      </div>

      <button type="button" className="auth-submit new-code-profile" onClick={onOpenProfile}>
        <NameLine before={t.profile[0]} name={name} after={t.profile[1]} />
      </button>
    </AuthLayout>
  );
}
