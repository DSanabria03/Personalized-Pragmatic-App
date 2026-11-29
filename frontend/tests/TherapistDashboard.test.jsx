// The Overview's week picker: the date range opens a list of weeks; choosing one shows that week's numbers.
import { describe, expect, it } from 'vitest';
import TherapistDashboard from '../src/components/TherapistDashboard';
import thisWeek from './fixtures/children.json';
import lastWeek from './fixtures/children-last-week.json';
import { click, fakeBackend, press, render, settle, textOf } from './render';

const session = { token: 't', role: 'therapist', name: 'Dr. Emma' };

async function openDashboard(language = 'en') {
  const calls = fakeBackend({
    '/api/children': (path) => (path.includes('week=2026-11-16') ? lastWeek : thisWeek),
  });
  const page = await render(
    <TherapistDashboard session={session} onNavigate={() => {}} onLogout={() => {}} onOpenChild={() => {}} />,
    { language },
  );
  await settle();
  return { page, calls };
}

const rangeButton = (page) => page.querySelector('.ov-range');
const menu = (page) => page.querySelector('.ov-range-menu');
const stat = (page, i) => textOf(page.querySelectorAll('.ov-stat')[i]);

describe('week picker', () => {
  it('shows this week and asks the backend without a week', async () => {
    const { page, calls } = await openDashboard();
    expect(calls).toEqual(['/api/children']);
    expect(textOf(rangeButton(page))).toBe('23 Nov – 29 Nov 2026');
    expect(rangeButton(page).getAttribute('aria-expanded')).toBe('false');
    expect(menu(page)).toBeNull();
  });

  it('opens the last 12 weeks, newest first, with this week selected', async () => {
    const { page } = await openDashboard();
    await click(rangeButton(page));
    expect(rangeButton(page).getAttribute('aria-expanded')).toBe('true');
    const options = [...menu(page).querySelectorAll('[role="option"]')];
    expect(options).toHaveLength(12);
    expect(textOf(options[0])).toBe('23 Nov – 29 Nov 2026This week');
    expect(textOf(options[1])).toBe('16 Nov – 22 Nov 2026Last week');
    expect(textOf(options[11])).toMatch(/^7 Sept? – 13 Sept? 2026$/);            // 11 weeks before, no label
    expect(options.map((o) => o.getAttribute('aria-selected'))).toEqual(['true', ...Array(11).fill('false')]);
  });

  it("shows another week's numbers when it is chosen", async () => {
    const { page, calls } = await openDashboard();
    expect(stat(page, 1)).toContain('this week');
    await click(rangeButton(page));
    await click(menu(page).querySelectorAll('[role="option"] button')[1]);
    await settle();

    expect(calls.at(-1)).toBe('/api/children?week=2026-11-16');
    expect(menu(page)).toBeNull();                                         // the list closes
    expect(textOf(rangeButton(page))).toBe('16 Nov – 22 Nov 2026');
    expect(stat(page, 1)).toContain(String(lastWeek.activities_week));
    expect(stat(page, 1)).toContain('that week');
    expect(stat(page, 2)).toContain('30m');
    expect(textOf(page.querySelector('.ov-table, .ov-dir'))).toContain('THAT WEEK');
  });

  it('goes back to this week without asking for a week', async () => {
    const { page, calls } = await openDashboard();
    await click(rangeButton(page));
    await click(menu(page).querySelectorAll('[role="option"] button')[1]);
    await settle();
    await click(rangeButton(page));
    await click(menu(page).querySelectorAll('[role="option"] button')[0]);
    await settle();
    expect(calls.at(-1)).toBe('/api/children');
    expect(textOf(rangeButton(page))).toBe('23 Nov – 29 Nov 2026');
  });

  it('closes with Escape and with a click anywhere else', async () => {
    const { page } = await openDashboard();
    await click(rangeButton(page));
    await press('Escape');
    expect(menu(page)).toBeNull();
    await click(rangeButton(page));
    await click(page.querySelector('.ov-subtitle'));
    expect(menu(page)).toBeNull();
    await click(rangeButton(page));
    await click(rangeButton(page));                                        // the button opens and closes it
    expect(menu(page)).toBeNull();
  });

  it('is in Italian', async () => {
    const { page } = await openDashboard('it');
    expect(textOf(rangeButton(page))).toBe('23 nov – 29 nov 2026');
    await click(rangeButton(page));
    const options = [...menu(page).querySelectorAll('[role="option"]')];
    expect(textOf(options[0])).toContain('Questa settimana');
    expect(textOf(options[1])).toContain('Settimana scorsa');
    expect(menu(page).getAttribute('aria-label')).toBe('Scegli una settimana');
  });
});
