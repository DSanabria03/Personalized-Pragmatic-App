// The small helpers behind the language, the week picker and the therapist's pages.
import { describe, expect, it } from 'vitest';
import { dateLocale, toLanguage } from '../src/utils/i18n';
import {
  SORT_OPTIONS, STATUS_OPTIONS, ageLabel, greeting, previousWeeks, shortDate, weekRange,
} from '../src/utils/therapist';
import {
  CATEGORIES, SUPPORT_LABELS, SUPPORT_LEVELS, SUPPORT_PHRASES, currentFocus, getCategory, localCategory,
} from '../src/data/activities';

describe('language', () => {
  it('is English unless Italian was chosen', () => {
    expect(toLanguage('it')).toBe('it');
    expect(toLanguage('en')).toBe('en');
    expect(toLanguage(undefined)).toBe('en');
    expect(toLanguage('fr')).toBe('en');
  });

  it('writes dates the way each language does', () => {
    expect(dateLocale('it')).toBe('it-IT');
    expect(dateLocale('en')).toBe('en-GB');
  });
});

describe('weeks', () => {
  it('shows a week from Monday to Sunday', () => {
    expect(weekRange('2026-11-16')).toBe('16 Nov – 22 Nov 2026');
    expect(weekRange('2026-11-16', 'it')).toBe('16 nov – 22 nov 2026');
  });

  it('writes both years when the week crosses the new year', () => {
    expect(weekRange('2026-12-28')).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('is empty without a week', () => {
    expect(weekRange(null)).toBe('');
  });

  it('lists this week and the ones before it, newest first', () => {
    const weeks = previousWeeks('2026-11-23', 12);
    expect(weeks).toHaveLength(12);
    expect(weeks.slice(0, 3)).toEqual(['2026-11-23', '2026-11-16', '2026-11-09']);
    expect(weeks[11]).toBe('2026-09-07');
    expect(previousWeeks('2026-01-05', 2)).toEqual(['2026-01-05', '2025-12-29']);   // across the new year
  });

  it('shows a short date in each language', () => {
    expect(shortDate('2026-11-23 12:00:00')).toBe('23 Nov');
    expect(shortDate('2026-11-23 12:00:00', 'it')).toBe('23 nov');
    expect(shortDate(null)).toBe('—');
  });
});

describe('therapist texts', () => {
  it('writes the age in each language', () => {
    expect(ageLabel('8')).toBe('8 years');
    expect(ageLabel('8', 'it')).toBe('8 anni');
    expect(ageLabel('1', 'it')).toBe('1 anno');
    expect(ageLabel('8 years', 'it')).toBe('8 years');      // free text stays as it was written
  });

  it('says hello in each language', () => {
    expect(['Good morning', 'Good afternoon', 'Good evening']).toContain(greeting('en'));
    expect(['Buongiorno', 'Buon pomeriggio', 'Buonasera']).toContain(greeting('it'));
  });

  it('has every filter and sort option in both languages', () => {
    for (const option of [...STATUS_OPTIONS, ...SORT_OPTIONS]) {
      expect(option.label.en).toBeTruthy();
      expect(option.label.it).toBeTruthy();
      expect(option.label.it).not.toBe(option.label.en);
    }
  });
});

describe('activities', () => {
  it('has every category in Italian', () => {
    for (const category of CATEGORIES) {
      const italian = localCategory(category, 'it');
      expect(italian.title).toBeTruthy();
      expect(italian.description).toBeTruthy();
      expect(italian.title).not.toBe(category.title);
      expect(italian.id).toBe(category.id);          // the id stays the same: the backend knows it
    }
  });

  it('finds a category in a language', () => {
    expect(getCategory('hidden_requests', 'it').title).toBe('Richieste nascoste');
    expect(getCategory('hidden_requests').title).toBe(CATEGORIES[0].title);
    expect(getCategory('nothing', 'it')).toBeNull();
    expect(currentFocus('it').title).toBe('Richieste nascoste');
  });

  it('has a text for every support level in both languages', () => {
    for (const lang of ['en', 'it']) {
      expect(Object.keys(SUPPORT_PHRASES[lang]).sort()).toEqual([...SUPPORT_LEVELS].sort());
      expect(Object.keys(SUPPORT_LABELS[lang]).sort()).toEqual([...SUPPORT_LEVELS].sort());
    }
  });
});
