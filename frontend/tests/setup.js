// What jsdom doesn't have and the screens use: a fake browser that is enough for the tests.
import { afterEach, vi } from 'vitest';
import { unmountAll } from './render';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

window.scrollTo = () => {};
window.matchMedia = (query) => ({
  matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
});
window.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => {
  unmountAll();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});
