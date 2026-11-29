import { useEffect, useRef, useState } from 'react';
import TherapistLayout from './TherapistLayout';
import { currentFocus } from '../data/activities';
import { useLanguage } from '../utils/i18n';
import {
  SORT_OPTIONS, STATUS_OPTIONS, ageLabel, filterChildren, formatMinutes, greeting, previousWeeks, shortDate, useChildren,
  weekRange,
} from '../utils/therapist';
import '../styles/TherapistDashboard.css';

// The therapist's Overview (Figma 645:75): one week's numbers for the whole practice, the activities of each day,
// and the children (4 per page). All real data from GET /api/children.
// The date range (top right) opens a list of the last weeks: choosing one shows that week's numbers.

const PAGE_SIZE = 4;
const WEEKS_SHOWN = 12; // this week and the 11 before it
const icon = (name) => `/resources/therapist/${name}.svg`;

const TEXT = {
  en: {
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    subtitle: 'A little overview of how your explorers are growing.',
    week: 'Week', weeks: 'Choose a week', thisWeek: 'This week', lastWeek: 'Last week',
    active: 'Children active', registered: (n) => `of ${n} registered children`,
    completed: 'Activities completed', across: (current) => (current ? 'Across your practice this week' : 'Across your practice that week'),
    time: 'Time spent exploring', pace: 'At each child’s own pace',
    trends: 'Little moments of practice', trendsSub: 'Completed activities · all children', total: (n) => `${n} total`,
    explorers: 'Your little explorers', manage: 'Manage all children', search: 'Search name or child ID',
    show: 'Show', sortBy: 'Sort by',
    columns: ['CHILD', 'CURRENT FOCUS', 'THIS WEEK', 'LAST ACTIVE'], columnsPast: ['CHILD', 'CURRENT FOCUS', 'THAT WEEK', 'LAST ACTIVE'],
    noChildren: 'No children yet.', addFirst: 'Add your first child', noMatch: 'No children match this search.',
    activities: (n) => `${n} ${n === 1 ? 'activity' : 'activities'}`, view: 'View profile',
    showing: (shown, all) => `Showing ${shown} of ${all} children`, pages: 'Pages', next: 'Next page',
  },
  it: {
    days: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    subtitle: 'Una piccola panoramica di come crescono i tuoi esploratori.',
    week: 'Settimana', weeks: 'Scegli una settimana', thisWeek: 'Questa settimana', lastWeek: 'Settimana scorsa',
    active: 'Bambini attivi', registered: (n) => `su ${n} bambini registrati`,
    completed: 'Attività completate', across: (current) => (current ? 'In tutto il tuo studio questa settimana' : 'In tutto il tuo studio quella settimana'),
    time: 'Tempo di esplorazione', pace: 'Con i tempi di ogni bambino',
    trends: 'Piccoli momenti di pratica', trendsSub: 'Attività completate · tutti i bambini', total: (n) => `${n} in totale`,
    explorers: 'I tuoi piccoli esploratori', manage: 'Gestisci tutti i bambini', search: 'Cerca nome o codice',
    show: 'Mostra', sortBy: 'Ordina per',
    columns: ['BAMBINO', 'FOCUS ATTUALE', 'QUESTA SETTIMANA', 'ULTIMA ATTIVITÀ'], columnsPast: ['BAMBINO', 'FOCUS ATTUALE', 'QUELLA SETTIMANA', 'ULTIMA ATTIVITÀ'],
    noChildren: 'Ancora nessun bambino.', addFirst: 'Aggiungi il tuo primo bambino', noMatch: 'Nessun bambino corrisponde alla ricerca.',
    activities: (n) => `${n} attività`, view: 'Vedi profilo',
    showing: (shown, all) => `${shown} di ${all} bambini`, pages: 'Pagine', next: 'Pagina successiva',
  },
};

export default function TherapistDashboard({ session, onNavigate, onLogout, onOpenChild }) {
  const lang = useLanguage();
  const t = TEXT[lang];
  const [week, setWeek] = useState(null); // Monday of the chosen week; null: this week
  const { data, error } = useChildren(onLogout, week);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('last');
  const [page, setPage] = useState(0);

  const children = data ? filterChildren(data.children, { search, status, sort }) : [];
  const pages = Math.max(1, Math.ceil(children.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = children.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const maxDay = data ? Math.max(1, ...data.activities_per_day) : 1;
  const isThisWeek = !data || data.week_start === data.this_week_start;
  const changeFilter = (set) => (e) => { set(e.target.value); setPage(0); };
  const focus = currentFocus(lang);

  return (
    <TherapistLayout active="dashboard" session={session} onNavigate={onNavigate} onLogout={onLogout}>
      <div className="ov">
        <header className="ov-header">
          <h1 className="ov-title">{greeting(lang)}, {session.name}.</h1>
          <p className="ov-subtitle">{t.subtitle}</p>
          {data && (
            <WeekPicker weekStart={data.week_start} thisWeek={data.this_week_start || data.week_start} t={t} lang={lang}
              onPick={(monday) => { setWeek(monday === data.this_week_start ? null : monday); setPage(0); }} />
          )}
        </header>

        {error && <p className="tl-error">{error}</p>}

        {data && (
          <>
            <section className="ov-stats" aria-label={weekRange(data.week_start, lang)}>
              <Stat title={t.active} icon="stat-people" value={data.children_active_week}
                note={t.registered(data.children_registered)} />
              <Stat title={t.completed} icon="stat-chart" value={data.activities_week}
                note={t.across(isThisWeek)} />
              <Stat title={t.time} icon="stat-clock" value={formatMinutes(data.practice_minutes_week)}
                note={t.pace} />
            </section>

            <section className="ov-trends" aria-label={t.trends}>
              <h2 className="ov-trends-title">{t.trends}</h2>
              <p className="ov-trends-sub">{t.trendsSub}</p>
              <p className="ov-trends-total">{t.total(data.activities_week)}</p>
              <div className="ov-bars">
                {data.activities_per_day.map((n, i) => (
                  <div key={t.days[i]} className="ov-bar">
                    <div className="ov-bar-track">
                      {n > 0 && (
                        <div className="ov-bar-fill" style={{ height: `${(100 * n) / maxDay}%` }}>
                          <span>{n}</span>
                        </div>
                      )}
                    </div>
                    <span className="ov-bar-day">{t.days[i]}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="ov-dir" aria-label={t.explorers}>
              <div className="ov-dir-head">
                <h2 className="tl-heading">{t.explorers}</h2>
                <button type="button" className="ov-manage" onClick={() => onNavigate('go_children')}>{t.manage}</button>
              </div>

              <div className="ov-controls">
                <label className="ov-search">
                  <img src={icon('search-18')} alt="" />
                  <input value={search} onChange={changeFilter(setSearch)} placeholder={t.search} aria-label={t.search} />
                </label>
                <div className="tl-select ov-filter">
                  <span>{STATUS_OPTIONS.find((o) => o.id === status).label[lang]}</span>
                  <img src={icon('chevron-down-18')} alt="" />
                  <select value={status} onChange={changeFilter(setStatus)} aria-label={t.show}>
                    {STATUS_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label[lang]}</option>)}
                  </select>
                </div>
                <div className="tl-select ov-sort">
                  <span>{SORT_OPTIONS.find((o) => o.id === sort).label[lang]}</span>
                  <img src={icon('chevron-down-18')} alt="" />
                  <select value={sort} onChange={changeFilter(setSort)} aria-label={t.sortBy}>
                    {SORT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label[lang]}</option>)}
                  </select>
                </div>
              </div>

              <div className="ov-columns" aria-hidden="true">
                {(isThisWeek ? t.columns : t.columnsPast).map((label, i) => (
                  <span key={label} className={['ov-col-child', 'ov-col-focus', 'ov-col-week', 'ov-col-last'][i]}>{label}</span>
                ))}
              </div>

              <ul className="ov-rows">
                {data.children.length === 0 && (
                  <li className="tl-empty">
                    {t.noChildren} <button type="button" onClick={() => onNavigate('go_add_child')}>{t.addFirst}</button>
                  </li>
                )}
                {data.children.length > 0 && shown.length === 0 && <li className="tl-empty">{t.noMatch}</li>}
                {shown.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="ov-row" onClick={() => onOpenChild(c.id)}>
                      <span className="ov-row-mark" />
                      <span className="ov-row-name">{c.name}</span>
                      <span className="ov-row-meta">{[ageLabel(c.age, lang), c.code].filter(Boolean).join(' · ')}</span>
                      <span className="ov-row-focus">{focus.title}</span>
                      <span className="ov-row-week">{t.activities(c.activities_week)}</span>
                      <span className="ov-row-last">{shortDate(c.last_active, lang)}</span>
                      <span className="ov-row-view">{t.view}</span>
                      <img className="ov-row-arrow" src={icon('view-arrow')} alt="" />
                    </button>
                  </li>
                ))}
              </ul>

              <div className="ov-foot">
                <p>{t.showing(shown.length, children.length)}</p>
                {data.children.length > 0 && (
                  <nav className="ov-pages" aria-label={t.pages}>
                    {Array.from({ length: pages }, (_, i) => (
                      <button key={i} type="button" aria-current={i === current ? 'page' : undefined} onClick={() => setPage(i)}>
                        {i + 1}
                      </button>
                    ))}
                    <button type="button" className="ov-next" aria-label={t.next} disabled={current === pages - 1}
                      onClick={() => setPage(current + 1)}>
                      <img src={icon('next-page')} alt="" />
                    </button>
                  </nav>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </TherapistLayout>
  );
}

// The date range of the design, as a button: it opens the list of the last weeks (newest first).
// Closes when a week is chosen, with Escape or with a click anywhere else.
function WeekPicker({ weekStart, thisWeek, onPick, t, lang }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const weeks = previousWeeks(thisWeek, WEEKS_SHOWN);
  const name = (monday, i) => (i === 0 ? t.thisWeek : i === 1 ? t.lastWeek : null);

  return (
    <div className="ov-range-box" ref={box}>
      <button type="button" className={`ov-range${open ? ' is-open' : ''}`} aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${t.week}: ${weekRange(weekStart, lang)}`} onClick={() => setOpen((v) => !v)}>
        <span>{weekRange(weekStart, lang)}</span>
        <img src={icon('chevron-down-18')} alt="" />
      </button>
      {open && (
        <ul className="ov-range-menu" role="listbox" aria-label={t.weeks}>
          {weeks.map((monday, i) => (
            <li key={monday} role="option" aria-selected={monday === weekStart}>
              <button type="button" className={monday === weekStart ? 'is-selected' : ''}
                onClick={() => { onPick(monday); setOpen(false); }}>
                <span>{weekRange(monday, lang)}</span>
                {name(monday, i) && <small>{name(monday, i)}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ title, icon: name, value, note }) {
  return (
    <div className="ov-stat">
      <p className="ov-stat-title">{title}</p>
      <img className="ov-stat-icon" src={icon(name)} alt="" />
      <p className="ov-stat-value">{value}</p>
      <p className="ov-stat-note">{note}</p>
    </div>
  );
}
