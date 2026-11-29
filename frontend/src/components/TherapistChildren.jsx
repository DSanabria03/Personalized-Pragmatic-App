import { useState } from 'react';
import TherapistLayout from './TherapistLayout';
import { SUPPORT_LABELS, currentFocus } from '../data/activities';
import { useLanguage } from '../utils/i18n';
import {
  SORT_OPTIONS, STATUS_OPTIONS, ageLabel, avatarClass, avatarOf, filterChildren, isNew, practisedThisWeek, shortDate, useChildren,
  weekRange,
} from '../utils/therapist';
import '../styles/TherapistChildren.css';

// Every child of the therapist (Figma 645:364), as cards. "View profile" opens the child's page.
// Practice days: one mark per day of the child's weekly goal (set in "Edit profile" on the child's page).

const icon = (name) => `/resources/therapist/${name}.svg`;

const TEXT = {
  en: {
    eyebrow: 'YOUR PRACTICE', title: 'Children', add: 'Add a child',
    subtitle: 'Every little explorer, in one place. Find a child and follow their practice journey.',
    glance: 'Practice at a glance', inPractice: 'Children in your practice', everyone: 'A little journey for everyone',
    practising: 'Practising this week', starting: 'Getting started', firstStep: 'Ready for their first little step',
    explorers: 'Your little explorers', search: 'Search by child’s name', show: 'Show', sort: 'Sort', sortBy: 'Sort by',
    noChildren: 'No children yet.', addFirst: 'Add your first child', noMatch: 'No children match this search.',
    new: 'New', focus: 'Current focus', support: 'Support level', firstActivity: 'Ready for a first activity',
    daysWeek: 'Practice days this week', days: (done, goal) => `${done} / ${goal} days`, noPractice: 'No practice yet',
    lastActive: (date) => `Last active ${date}`, view: 'View profile', viewOf: (name) => `View ${name}’s profile`,
  },
  it: {
    eyebrow: 'IL TUO STUDIO', title: 'Bambini', add: 'Aggiungi un bambino',
    subtitle: 'Tutti i piccoli esploratori in un solo posto. Trova un bambino e segui il suo percorso.',
    glance: 'La pratica in breve', inPractice: 'Bambini nel tuo studio', everyone: 'Un piccolo viaggio per ognuno',
    practising: 'Si esercitano questa settimana', starting: 'Agli inizi', firstStep: 'Pronti per il loro primo piccolo passo',
    explorers: 'I tuoi piccoli esploratori', search: 'Cerca per nome del bambino', show: 'Mostra', sort: 'Ordina', sortBy: 'Ordina per',
    noChildren: 'Ancora nessun bambino.', addFirst: 'Aggiungi il tuo primo bambino', noMatch: 'Nessun bambino corrisponde alla ricerca.',
    new: 'Nuovo', focus: 'Focus attuale', support: 'Livello di supporto', firstActivity: 'Pronto per una prima attività',
    daysWeek: 'Giorni di pratica questa settimana', days: (done, goal) => `${done} / ${goal} giorni`, noPractice: 'Ancora nessuna pratica',
    lastActive: (date) => `Ultima attività ${date}`, view: 'Vedi profilo', viewOf: (name) => `Vedi il profilo di ${name}`,
  },
};

export default function TherapistChildren({ session, onNavigate, onLogout, onOpenChild }) {
  const lang = useLanguage();
  const t = TEXT[lang];
  const { data, error } = useChildren(onLogout);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('last');

  const all = data ? data.children : [];
  const children = filterChildren(all, { search, status, sort });

  return (
    <TherapistLayout active="children" session={session} onNavigate={onNavigate} onLogout={onLogout}>
      <div className="tc">
        <header className="tc-header">
          <div>
            <p className="tl-eyebrow">{t.eyebrow}</p>
            <h1 className="tl-title">{t.title}</h1>
            <p className="tl-subtitle">{t.subtitle}</p>
          </div>
          <button type="button" className="tc-add" onClick={() => onNavigate('go_add_child')}>
            <img src={icon('plus')} alt="" />{t.add}
          </button>
        </header>

        {error && <p className="tl-error">{error}</p>}

        {data && (
          <>
            <section className="tc-glance" aria-label={t.glance}>
              <Summary value={all.length} title={t.inPractice} note={t.everyone} />
              <span className="tc-glance-divider" />
              <Summary value={all.filter(practisedThisWeek).length} title={t.practising} note={weekRange(data.week_start, lang)} />
              <span className="tc-glance-divider" />
              <Summary value={all.filter(isNew).length} title={t.starting} note={t.firstStep} />
            </section>

            <section className="tc-dir" aria-label={t.explorers}>
              <h2 className="tl-heading">{t.explorers}</h2>
              <div className="tc-controls">
                <label className="tc-search">
                  <img src={icon('search-17')} alt="" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.search}
                    aria-label={t.search} />
                </label>
                <div className="tl-select tc-filter">
                  <span>{STATUS_OPTIONS.find((o) => o.id === status).label[lang]}</span>
                  <img src={icon('chevron-down-16')} alt="" />
                  <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.show}>
                    {STATUS_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label[lang]}</option>)}
                  </select>
                </div>
                <div className="tl-select tc-sort">
                  <span>{t.sort}: {SORT_OPTIONS.find((o) => o.id === sort).label[lang]}</span>
                  <img src={icon('chevron-down-16')} alt="" />
                  <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t.sortBy}>
                    {SORT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label[lang]}</option>)}
                  </select>
                </div>
              </div>

              {all.length === 0 && (
                <p className="tl-empty">
                  {t.noChildren} <button type="button" onClick={() => onNavigate('go_add_child')}>{t.addFirst}</button>
                </p>
              )}
              {all.length > 0 && children.length === 0 && <p className="tl-empty">{t.noMatch}</p>}

              <ul className="tc-cards">
                {children.map((c) => <ChildCard key={c.id} child={c} onOpen={() => onOpenChild(c.id)} t={t} lang={lang} />)}
              </ul>
            </section>
          </>
        )}
      </div>
    </TherapistLayout>
  );
}

function Summary({ value, title, note }) {
  return (
    <div className="tc-summary">
      <p className="tc-summary-value">{value}</p>
      <div>
        <p className="tc-summary-title">{title}</p>
        <p className="tc-summary-note">{note}</p>
      </div>
    </div>
  );
}

function ChildCard({ child, onOpen, t, lang }) {
  const fresh = isNew(child);
  const goal = child.weekly_goal;
  return (
    <li className="tc-card">
      <div className="tc-identity">
        <img className={`tc-avatar${avatarClass(child.pip)}`} src={avatarOf(child.pip)} alt="" />
        <div className="tc-identity-text">
          <p className="tc-name" title={child.name}>{child.name}</p>
          <p className="tc-age">{ageLabel(child.age, lang)}</p>
        </div>
        {fresh && <span className="tc-new">{t.new}</span>}
      </div>

      <div className="tc-details">
        <div className="tc-focus">
          <p className="tc-label">{t.focus}</p>
          <p className="tc-focus-value">{currentFocus(lang).title}</p>
        </div>
        <div className="tc-support">
          <p className="tc-label">{t.support}</p>
          <p className="tc-support-value">{SUPPORT_LABELS[lang][child.support_level] || child.support_level}</p>
        </div>
      </div>

      <div className="tc-week">
        <p className="tc-week-text">
          <span>{fresh ? t.firstActivity : t.daysWeek}</span>
          <span>{t.days(child.practice_days_week, goal)}</span>
        </p>
        <div className="tc-marks" aria-hidden="true">
          {Array.from({ length: goal }, (_, i) => <span key={i} className={i < child.practice_days_week ? 'is-done' : ''} />)}
        </div>
      </div>

      <div className="tc-foot">
        <p>{fresh ? t.noPractice : t.lastActive(shortDate(child.last_active, lang))}</p>
        <button type="button" className="tc-view" onClick={onOpen} aria-label={t.viewOf(child.name)}>
          {t.view}<img src={icon('arrow-right-15')} alt="" />
        </button>
      </div>
    </li>
  );
}
