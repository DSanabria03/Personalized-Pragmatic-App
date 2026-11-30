import { useEffect, useState } from 'react';
import { api } from '../api';
import TherapistLayout from './TherapistLayout';
import { badgeIcon } from '../utils/badges';
import { SUPPORT_LABELS, SUPPORT_LEVELS, SUPPORT_PHRASES, WEEKLY_GOALS, currentFocus, getCategory } from '../data/activities';
import { useLanguage } from '../utils/i18n';
import {
  ageLabel, avatarClass, avatarOf, formatMinutes, sceneName, shortDate, useChildren, weekRange,
} from '../utils/therapist';
import '../styles/TherapistChild.css';

// One child's page (Figma 645:681, "Analytics" in the menu): who they are, this week, and their practice.
// Below the design, what the old dashboard showed and the Figma doesn't have (kept on purpose):
// all-time numbers, first try per scene, the login code (and a new one), level and badges, recent choices.
//   childId  the child to show (none: the first one)

const icon = (name) => `/resources/therapist/${name}.svg`;

const TEXT = {
  en: {
    eyebrow: 'YOUR PRACTICE', title: 'Children', subtitle: 'A closer look at each little explorer’s practice journey.',
    child: 'Child', noChildren: 'No children yet.', addFirst: 'Add your first child',
    resetConfirm: (name) => `Create a new login code for ${name}? The old code will stop working.`,
    profileOf: (name) => `${name}’s profile`,
    description: (support, focus) => `Practising everyday communication through play, with ${support} and a focus on ${focus}.`,
    lastActive: (date) => `Last active ${date}`, noPractice: 'No practice yet',
    journey: (name) => `${name.toUpperCase()}’S JOURNEY`, edit: 'Edit profile', focus: 'Current focus', support: 'Support level',
    goal: 'Weekly goal', days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    week: 'Little steps this week', activities: 'Activities completed', thisWeek: 'this week', time: 'Practice time',
    ownPace: (name) => `at ${name}’s own pace`, practiceDays: 'Practice days', ofGoal: 'of the weekly goal',
    chartTitle: 'Exploring, one activity at a time', chartSub: (name) => `Completed activities in ${name}’s current learning journey`,
    participation: 'Completion shows participation, not ability.', focusEyebrow: 'CURRENT FOCUS',
    approach: (level) => `${SUPPORT_LABELS.en[level] || level} practice · one small step at a time`, viewActivities: 'View activities',
    allTime: 'All-time progress', stories: 'Stories completed', inTotal: 'in total', secrets: 'Secret messages found',
    firstTry: 'Found on the first try', firstTrySub: (name) => `For each scene: how often ${name} found the hidden meaning on the first try`,
    notPlayed: 'Not played yet.', timesOf: (found, played, rate) => `${found} of ${played} ${played === 1 ? 'time' : 'times'} (${rate}%)`,
    code: 'LOGIN CODE', codeHelp: (name) => `${name} enters this code on the child login screen.`, newCode: 'New login code',
    oldCode: 'The old code stops working.', level: (n) => `Level ${n}`, xpLabel: 'XP in this level',
    toNext: (n) => `${n} XP to the next level`, earned: '✓ Earned', choices: 'Recent choices', noChoices: 'No choices yet.',
    columns: ['When', 'Scene', 'Choice', 'Try', 'Result', 'What Pip said'], found: '✓ found', explained: 'explained',
    editTitle: (name) => `Edit ${name}’s profile`, perWeek: (n) => `${n} ${n === 1 ? 'day' : 'days'} a week`,
    cancel: 'Cancel', saving: 'Saving…', save: 'Save changes',
  },
  it: {
    eyebrow: 'IL TUO STUDIO', title: 'Bambini', subtitle: 'Uno sguardo più da vicino al percorso di ogni piccolo esploratore.',
    child: 'Bambino', noChildren: 'Ancora nessun bambino.', addFirst: 'Aggiungi il tuo primo bambino',
    resetConfirm: (name) => `Creare un nuovo codice di accesso per ${name}? Il vecchio codice smetterà di funzionare.`,
    profileOf: (name) => `Profilo di ${name}`,
    description: (support, focus) => `Si esercita nella comunicazione di tutti i giorni giocando, con ${support} e un focus su: ${focus}.`,
    lastActive: (date) => `Ultima attività ${date}`, noPractice: 'Ancora nessuna pratica',
    journey: (name) => `IL PERCORSO DI ${name.toUpperCase()}`, edit: 'Modifica profilo', focus: 'Focus attuale', support: 'Livello di supporto',
    goal: 'Obiettivo settimanale', days: (n) => `${n} ${n === 1 ? 'giorno' : 'giorni'}`,
    week: 'Piccoli passi questa settimana', activities: 'Attività completate', thisWeek: 'questa settimana', time: 'Tempo di pratica',
    ownPace: (name) => `con i tempi di ${name}`, practiceDays: 'Giorni di pratica', ofGoal: 'dell’obiettivo settimanale',
    chartTitle: 'Esplorare, un’attività alla volta', chartSub: (name) => `Attività completate nel percorso attuale di ${name}`,
    participation: 'Il completamento mostra la partecipazione, non l’abilità.', focusEyebrow: 'FOCUS ATTUALE',
    approach: (level) => `Pratica ${{ Guided: 'guidata', Supported: 'supportata', Independent: 'autonoma' }[level] || level} · un piccolo passo alla volta`, viewActivities: 'Vedi le attività',
    allTime: 'Progressi totali', stories: 'Storie completate', inTotal: 'in totale', secrets: 'Messaggi segreti trovati',
    firstTry: 'Trovato al primo tentativo', firstTrySub: (name) => `Per ogni scena: quante volte ${name} ha trovato il significato nascosto al primo tentativo`,
    notPlayed: 'Non ancora giocato.', timesOf: (found, played, rate) => `${found} su ${played} ${played === 1 ? 'volta' : 'volte'} (${rate}%)`,
    code: 'CODICE DI ACCESSO', codeHelp: (name) => `${name} inserisce questo codice nella schermata di accesso dei bambini.`, newCode: 'Nuovo codice di accesso',
    oldCode: 'Il vecchio codice smette di funzionare.', level: (n) => `Livello ${n}`, xpLabel: 'XP in questo livello',
    toNext: (n) => `${n} XP al prossimo livello`, earned: '✓ Ottenuto', choices: 'Scelte recenti', noChoices: 'Ancora nessuna scelta.',
    columns: ['Quando', 'Scena', 'Scelta', 'Tentativo', 'Risultato', 'Cosa ha detto Pip'], found: '✓ trovato', explained: 'spiegato',
    editTitle: (name) => `Modifica il profilo di ${name}`, perWeek: (n) => `${n} ${n === 1 ? 'giorno' : 'giorni'} a settimana`,
    cancel: 'Annulla', saving: 'Salvataggio…', save: 'Salva modifiche',
  },
};

export default function TherapistChild({ session, childId, onNavigate, onLogout, onOpenChild }) {
  const lang = useLanguage();
  const t = TEXT[lang];
  const { data, error: listError, reload } = useChildren(onLogout);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  const id = childId ?? (data && data.children[0] ? data.children[0].id : null);

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    api(`/api/children/${id}?language=${lang}`)
      .then((d) => { if (!cancelled) { setDetail(d); setError(''); } })
      .catch((e) => { if (!cancelled) (e.status === 401 ? onLogout() : setError(e.message)); });
    return () => { cancelled = true; };
  }, [id, onLogout, lang]);

  const shown = detail && detail.child.id === id ? detail : null;

  const resetCode = async () => {
    if (!window.confirm(t.resetConfirm(shown.child.name))) return;
    try {
      const child = await api(`/api/children/${shown.child.id}/reset-code`, { method: 'POST' });
      setDetail({ ...shown, child: { ...shown.child, code: child.code } });
      reload();
    } catch (e) {
      setError(e.message);
    }
  };

  const savePlan = async (plan) => {
    const child = await api(`/api/children/${shown.child.id}`, { method: 'PATCH', body: plan });
    setDetail({ ...shown, child: { ...shown.child, support_level: child.support_level, weekly_goal: child.weekly_goal } });
    setEditing(false);
    reload();
  };

  return (
    <TherapistLayout active="child" session={session} onNavigate={onNavigate} onLogout={onLogout}>
      <div className="cd">
        <header className="cd-header">
          <div>
            <p className="tl-eyebrow">{t.eyebrow}</p>
            <h1 className="tl-title">{t.title}</h1>
            <p className="tl-subtitle">{t.subtitle}</p>
          </div>
          {data && data.children.length > 0 && (
            <div className="tl-select cd-switcher">
              <img src={icon('users-round')} alt="" />
              <span>{shown ? shown.child.name : ''}</span>
              <img src={icon('chevron-down-switcher')} alt="" />
              <select value={id ?? ''} onChange={(e) => onOpenChild(Number(e.target.value))} aria-label={t.child}>
                {data.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
        </header>

        {(error || listError) && <p className="tl-error">{error || listError}</p>}
        {data && data.children.length === 0 && (
          <p className="tl-empty">
            {t.noChildren} <button type="button" onClick={() => onNavigate('go_add_child')}>{t.addFirst}</button>
          </p>
        )}

        {shown && (
          <ChildView detail={shown} t={t} lang={lang} onEdit={() => setEditing(true)} onResetCode={resetCode}
            onViewActivities={() => onNavigate('go_activities')} />
        )}
        {shown && editing && <EditProfile child={shown.child} t={t} lang={lang} onSave={savePlan} onClose={() => setEditing(false)} />}
      </div>
    </TherapistLayout>
  );
}

function ChildView({ detail, t, lang, onEdit, onResetCode, onViewActivities }) {
  const { child, week, progress } = detail;
  const focus = currentFocus(lang);
  const support = SUPPORT_LABELS[lang][child.support_level] || child.support_level;
  const name = child.name;
  const categories = detail.categories.filter((c) => c.total > 0);

  return (
    <>
      <section className="cd-profile" aria-label={t.profileOf(name)}>
        <img className={`cd-avatar${avatarClass(child.pip)}`} src={avatarOf(child.pip)} alt="" />
        <div className="cd-identity">
          <p className="cd-name-row"><span className="cd-name">{name}</span><span>{ageLabel(child.age, lang)}</span></p>
          <p className="cd-description">
            {t.description(SUPPORT_PHRASES[lang][child.support_level], focus.title.toLowerCase())}
          </p>
          <p className="cd-last">{detail.last_active ? t.lastActive(shortDate(detail.last_active, lang)) : t.noPractice}</p>
        </div>
        <img className="cd-divider" src={icon('profile-divider')} alt="" />
        <div className="cd-journey">
          <div className="cd-journey-head">
            <p className="cd-journey-title">{t.journey(name)}</p>
            <button type="button" className="cd-edit" onClick={onEdit}>{t.edit}</button>
          </div>
          <div className="cd-plan">
            <Detail className="cd-plan-focus" label={t.focus} value={focus.title} />
            <Detail className="cd-plan-support" label={t.support} value={support} />
            <Detail className="cd-plan-goal" label={t.goal} value={t.days(child.weekly_goal)} />
          </div>
        </div>
      </section>

      <section className="cd-progress" aria-label={t.week}>
        <div className="cd-progress-head">
          <h2 className="tl-heading">{t.week}</h2>
          <div className="cd-range">
            <img src={icon('calendar-days')} alt="" />
            <span>{weekRange(week.start, lang)}</span>
            <img src={icon('chevron-down-16')} alt="" />
          </div>
        </div>

        <div className="cd-metrics">
          <Metric icon="circle-check" label={t.activities} value={week.activities} context={t.thisWeek} />
          <span className="cd-metric-divider" />
          <Metric icon="clock" label={t.time} value={formatMinutes(week.practice_minutes)} context={t.ownPace(name)} />
          <span className="cd-metric-divider" />
          <Metric icon="calendar-check" label={t.practiceDays} value={`${week.practice_days} / ${child.weekly_goal}`} context={t.ofGoal} />
        </div>

        <div className="cd-pair">
          <div className="cd-card cd-chart">
            <div>
              <h3 className="cd-card-title">{t.chartTitle}</h3>
              <p className="cd-card-sub">{t.chartSub(name)}</p>
            </div>
            {categories.map((c) => (
              <Bar key={c.category} label={getCategory(c.category, lang)?.title || sceneName(c.category)}
                value={`${c.done} / ${c.total}`} percent={(100 * c.done) / c.total} />
            ))}
            <p className="cd-note">{t.participation}</p>
          </div>

          <div className="cd-focus">
            <p className="cd-focus-eyebrow">{t.focusEyebrow}</p>
            <h3 className="cd-focus-title">{focus.focusTitle}</h3>
            <p className="cd-focus-text">{focus.focusText(name)}</p>
            <p className="cd-focus-approach">
              <img src={icon('hand-heart')} alt="" />{t.approach(child.support_level)}
            </p>
            <button type="button" className="cd-focus-button" onClick={onViewActivities}>
              {t.viewActivities}<img src={icon('arrow-right-white')} alt="" />
            </button>
          </div>
        </div>
      </section>

      {/* ---------- Not in the Figma: what the old dashboard showed ---------- */}
      <section className="cd-more" aria-label={t.allTime}>
        <h2 className="tl-heading">{t.allTime}</h2>

        <div className="cd-metrics cd-metrics-4">
          <Metric icon="circle-check" label={t.stories} value={progress.stories_completed} context={t.inTotal} />
          <span className="cd-metric-divider" />
          <Metric icon="message-circle" label={t.secrets} value={progress.secret_messages} context={t.inTotal} />
          <span className="cd-metric-divider" />
          <Metric icon="calendar-check" label={t.practiceDays} value={progress.active_days} context={t.inTotal} />
          <span className="cd-metric-divider" />
          <Metric icon="clock" label={t.time} value={formatMinutes(progress.practice_minutes)} context={t.inTotal} />
        </div>

        <div className="cd-pair">
          <div className="cd-card cd-scenes">
            <div>
              <h3 className="cd-card-title">{t.firstTry}</h3>
              <p className="cd-card-sub">{t.firstTrySub(name)}</p>
            </div>
            {detail.scenes.length === 0 ? <p className="cd-muted">{t.notPlayed}</p> : detail.scenes.map((s) => (
              <Bar key={s.scene_id} label={sceneName(s.scene_id)} percent={s.first_try_rate || 0}
                value={t.timesOf(s.first_try, s.times_played, s.first_try_rate ?? 0)} />
            ))}
          </div>

          <div className="cd-card cd-code">
            <p className="cd-focus-eyebrow">{t.code}</p>
            <p className="cd-code-value">{child.code}</p>
            <p className="cd-card-sub">{t.codeHelp(name)}</p>
            <button type="button" className="cd-outline" onClick={onResetCode}>{t.newCode}</button>
            <p className="cd-note">{t.oldCode}</p>
          </div>
        </div>

        <div className="cd-card cd-level">
          <div className="cd-level-head">
            <h3 className="cd-card-title">{t.level(progress.level)}</h3>
            <span>{progress.xp_in_level} / {progress.xp_per_level} XP</span>
          </div>
          <div className="cd-track" role="progressbar" aria-label={t.xpLabel} aria-valuemin={0}
            aria-valuemax={progress.xp_per_level} aria-valuenow={progress.xp_in_level}>
            <div style={{ width: `${(100 * progress.xp_in_level) / progress.xp_per_level}%` }} />
          </div>
          <p className="cd-card-sub">{t.toNext(progress.xp_per_level - progress.xp_in_level)}</p>
          <ul className="cd-badges">
            {progress.badges.map((b) => (
              <li key={b.id} className={b.earned ? 'is-earned' : ''}>
                <span className="cd-badge-icon">{badgeIcon(b.id)}</span>
                <div>
                  <p className="cd-badge-title">{b.title}</p>
                  <p className="cd-badge-text">{b.description}</p>
                  <p className="cd-badge-progress">{b.earned ? t.earned : `${b.progress} / ${b.target}`}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="cd-card cd-choices">
          <h3 className="cd-card-title">{t.choices}</h3>
          {detail.recent_attempts.length === 0 ? <p className="cd-muted">{t.noChoices}</p> : (
            <table>
              <thead>
                <tr>{t.columns.map((h) => <th key={h}>{h.toUpperCase()}</th>)}</tr>
              </thead>
              <tbody>
                {detail.recent_attempts.map((a, i) => (
                  <tr key={i}>
                    <td>{shortDate(a.created_at, lang)}</td>
                    <td>{sceneName(a.scene_id)}</td>
                    <td>{a.choice}</td>
                    <td>{a.attempt_number}</td>
                    <td>{a.is_correct ? t.found : a.outcome === 'reveal' ? t.explained : '…'}</td>
                    <td className="cd-said">{a.pip_said}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}

function Detail({ className, label, value }) {
  return (
    <div className={className}>
      <p className="cd-plan-label">{label}</p>
      <p className="cd-plan-value">{value}</p>
    </div>
  );
}

function Metric({ icon: name, label, value, context }) {
  return (
    <div className="cd-metric">
      <span className="cd-metric-symbol"><img src={icon(name)} alt="" /></span>
      <div className="cd-metric-content">
        <p className="cd-metric-label">{label}</p>
        <p className="cd-metric-value"><span>{value}</span>{context}</p>
      </div>
    </div>
  );
}

function Bar({ label, value, percent }) {
  return (
    <div className="cd-bar">
      <p className="cd-bar-label"><span>{label}</span><span>{value}</span></p>
      <div className="cd-track"><div style={{ width: `${percent}%` }} /></div>
    </div>
  );
}

// "Edit profile": the support level and the weekly goal (not in the Figma: same colours and fields as the design).
function EditProfile({ child, t, lang, onSave, onClose }) {
  const [support, setSupport] = useState(child.support_level);
  const [goal, setGoal] = useState(child.weekly_goal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ support_level: support, weekly_goal: goal });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="cd-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="cd-modal-card" role="dialog" aria-modal="true" aria-labelledby="cd-modal-title" onSubmit={submit}>
        <h2 id="cd-modal-title" className="tl-heading">{t.editTitle(child.name)}</h2>
        {error && <p className="tl-error">{error}</p>}
        <label className="cd-field">
          <span>{t.support}</span>
          <select value={support} onChange={(e) => setSupport(e.target.value)} autoFocus>
            {SUPPORT_LEVELS.map((s) => <option key={s} value={s}>{SUPPORT_LABELS[lang][s]}</option>)}
          </select>
        </label>
        <label className="cd-field">
          <span>{t.goal}</span>
          <select value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
            {WEEKLY_GOALS.map((g) => <option key={g} value={g}>{t.perWeek(g)}</option>)}
          </select>
        </label>
        <div className="cd-modal-actions">
          <button type="button" className="cd-cancel" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="cd-save" disabled={saving}>{saving ? t.saving : t.save}</button>
        </div>
      </form>
    </div>
  );
}
