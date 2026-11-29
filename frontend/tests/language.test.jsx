// The language chosen in Settings changes the whole app (not only Settings), and stays after a reload.
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import children from './fixtures/children.json';
import { click, fakeBackend, render, settle, textOf } from './render';

const SETTINGS_KEY = 'pip-settings';
const SESSION_KEY = 'pip-session';
const byText = (page, selector, text) => [...page.querySelectorAll(selector)].find((el) => textOf(el).trim() === text);

// Settings: choose a language and press the save button.
async function chooseLanguage(page, name) {
  await click(byText(page, '[role="radio"]', name));
  await click(page.querySelector('.kid-button'));
  await settle();
}

describe('the language of the whole app', () => {
  it('changes for a child or a visitor, from Settings', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ grownUpLock: false }));     // no 3-second hold in the test
    fakeBackend({});
    const page = await render(<App />);
    expect(textOf(page)).toContain('EXPLORER!');
    expect(document.documentElement.lang).toBe('en');

    await click(byText(page, '.page-nav button', 'Settings'));
    await chooseLanguage(page, 'Italiano');

    expect(textOf(page.querySelector('.picker-title'))).toBe('Giochiamoinsieme');      // "Save and play" opens Let's play
    expect(document.documentElement.lang).toBe('it');
    await click(page.querySelector('.page-logo'));
    expect(textOf(page)).toContain('ESPLORATORE!');                                       // Home is in Italian too
    expect(byText(page, '.page-nav button', 'Impostazioni')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)).language).toBe('it');

    await click(byText(page, '.page-nav button', 'Impostazioni'));
    await chooseLanguage(page, 'English');
    await click(page.querySelector('.page-logo'));
    expect(textOf(page)).toContain('EXPLORER!');
    expect(document.documentElement.lang).toBe('en');
  });

  it('changes the therapist pages, and Save goes back to the page they were on', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 't', role: 'therapist', name: 'Dr. Emma' }));
    fakeBackend({ '/api/me': { role: 'therapist' }, '/api/children': children });
    const page = await render(<App />);
    await settle();
    expect(textOf(page)).toContain('Your little explorers');

    await click(page.querySelector('.tl-settings'));
    await chooseLanguage(page, 'Italiano');

    expect(textOf(page)).toContain('I tuoi piccoli esploratori');
    expect(textOf(page)).toContain('Panoramica');
    expect(textOf(page.querySelector('.ov-range'))).toBe('23 nov – 29 nov 2026');
  });

  it('is remembered when the app is opened again', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ language: 'it' }));
    fakeBackend({});
    const page = await render(<App />);
    expect(textOf(page)).toContain('ESPLORATORE!');
    expect(document.documentElement.lang).toBe('it');
  });

  it('is English when nothing was chosen', async () => {
    fakeBackend({});
    const page = await render(<App />);
    expect(textOf(page)).toContain('EXPLORER!');
  });
});
