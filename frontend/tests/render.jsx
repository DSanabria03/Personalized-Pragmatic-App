// Draw a screen in the fake browser and wait for its effects (fetch included).
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageContext } from '../src/utils/i18n';

export async function render(element, { language = 'en' } = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<LanguageContext.Provider value={language}>{element}</LanguageContext.Provider>);
  });
  return container;
}

export const click = (element) => act(async () => {
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.click();
});

export const press = (key) => act(async () => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
});

// Wait for pending promises (a fetch that answers later).
export const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

// The visible text, with spaces made simple.
export const textOf = (element) => element.textContent.replace(/\s+/g, ' ');

// fetch() that answers each path with the data given ({ '/api/children': {...} }) and remembers what was asked.
export function fakeBackend(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    calls.push(path);
    const key = Object.keys(routes).find((k) => path.split('?')[0] === k);
    const body = key ? (typeof routes[key] === 'function' ? routes[key](path) : routes[key]) : {};
    return { ok: Boolean(key), status: key ? 200 : 404, json: async () => body };
  };
  return calls;
}
