// Small helpers shared by the therapist's pages (Overview, Children, a child's page, Activities).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { getPip } from '../data/pips';
import { dateLocale } from './i18n';

// GET /api/children: the numbers of one week (this week, or the Monday "week") and every child with their
// statistics. A login that is no longer valid logs out. Returns { data, error, reload }.
export function useChildren(onLogout, week = null) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    api(week ? `/api/children?week=${week}` : '/api/children')
      .then((d) => { setData(d); setError(''); })
      .catch((e) => (e.status === 401 ? onLogout() : setError(e.message)));
  }, [onLogout, week]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

// Dates from the backend are UTC, like "2026-11-01 17:03:22".
export function parseTs(ts) {
  return ts ? new Date(ts.replace(' ', 'T') + 'Z') : null;
}

const dayMonth = (date, lang) => date.toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'short', timeZone: 'UTC' });

// "1 Nov" / "1 nov" (in the therapist's time zone)
export function shortDate(ts, lang = 'en') {
  const date = parseTs(ts);
  return date ? date.toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'short' }) : '—';
}

// A week (Monday to Sunday) from its Monday "2026-10-26": "26 Oct – 1 Nov 2026".
export function weekRange(weekStart, lang = 'en') {
  if (!weekStart) return '';
  const monday = new Date(`${weekStart}T00:00:00Z`);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  const year = (d) => d.getUTCFullYear();
  const first = year(monday) === year(sunday) ? dayMonth(monday, lang) : `${dayMonth(monday, lang)} ${year(monday)}`;
  return `${first} – ${dayMonth(sunday, lang)} ${year(sunday)}`;
}

// The Mondays of this week and the weeks before it, newest first: ["2026-11-23", "2026-11-16", ...].
export function previousWeeks(thisWeekStart, count) {
  const monday = new Date(`${thisWeekStart}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(monday.getTime() - i * 7 * 86400000).toISOString().slice(0, 10));
}

// 288 -> "4h 48m", 42 -> "42m"
export function formatMinutes(minutes) {
  const m = Math.round(minutes || 0);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

// The age is free text in "Add a child": "8" becomes "8 years" ("8 anni"), "8 years" stays as it is.
export function ageLabel(age, lang = 'en') {
  const text = String(age || '').trim();
  if (!/^\d+$/.test(text)) return text;
  if (lang === 'it') return text === '1' ? '1 anno' : `${text} anni`;
  return text === '1' ? '1 year' : `${text} years`;
}

export function greeting(lang = 'en') {
  const hour = new Date().getHours();
  if (lang === 'it') return hour < 12 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera';
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

// "Dan’s"
export const possessive = (name) => `${name}’s`;

// The child's chosen Pip; Pip's face when they haven't chosen one yet (like the child's home).
export const avatarOf = (pip) => getPip(pip)?.img || '/resources/icon.png';
// Class for the avatar when there is no Pip yet: Pip's face is small, so it gets a light circle behind it.
export const avatarClass = (pip) => (getPip(pip) ? '' : ' is-default');

// "ready_to_order" -> "Ready to order"
export const sceneName = (id) => id.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

// A child who has never played yet ("New", "Getting started").
export const isNew = (child) => !child.last_active;
export const practisedThisWeek = (child) => child.activities_week > 0 || child.practice_days_week > 0;

// label: { en, it }
export const STATUS_OPTIONS = [
  { id: 'all', label: { en: 'All children', it: 'Tutti i bambini' } },
  { id: 'week', label: { en: 'Practising this week', it: 'Si esercitano questa settimana' } },
  { id: 'new', label: { en: 'Getting started', it: 'Agli inizi' } },
];

export const SORT_OPTIONS = [
  { id: 'last', label: { en: 'Last active', it: 'Ultima attività' } },
  { id: 'name', label: { en: 'Name', it: 'Nome' } },
];

// Search (name or login code), filter and sort the list of children.
export function filterChildren(children, { search = '', status = 'all', sort = 'last' }) {
  const text = search.trim().toLowerCase();
  const list = children.filter((c) => {
    if (text && !c.name.toLowerCase().includes(text) && !c.code.toLowerCase().includes(text)) return false;
    if (status === 'week') return practisedThisWeek(c);
    if (status === 'new') return isNew(c);
    return true;
  });
  const byName = (a, b) => a.name.localeCompare(b.name);
  if (sort === 'name') return list.sort(byName);
  // Most recent first; children who never played go last.
  return list.sort((a, b) => (b.last_active || '').localeCompare(a.last_active || '') || byName(a, b));
}
