// A new therapist: after "Create account" the app goes back to the log-in (not logged in), and logging in
// always opens the Overview (TherapistDashboard).
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import children from './fixtures/children.json';
import { click, render, settle } from './render';

const therapist = { id: 1, display_name: 'Dr. Emma', practice: 'Little Steps' };

// The backend: remembers every request (method, path, token) and answers register / login / logout / children.
function backend() {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const auth = options.headers && options.headers.Authorization;
    calls.push({ method: options.method || 'GET', path, auth });
    const answers = {
      '/api/auth/register': { token: 'new-account-token', role: 'therapist', therapist },
      '/api/auth/login': { token: 'login-token', role: 'therapist', therapist },
      '/api/auth/logout': { ok: true },
      '/api/children': children,
    };
    const body = answers[path];
    return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body || {} };
  };
  return calls;
}

// Typing in a React input: the value must be set the way the browser does it.
const type = (input, value) => act(async () => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const tick = (input) => act(async () => { input.click(); });

// Home -> "Log in" -> the log-in page
async function openLogin() {
  const calls = backend();
  const page = await render(<App />);
  await click(page.querySelector('button.home-login'));
  return { page, calls };
}

describe('therapist registration', () => {
  it('goes back to the log-in page without staying logged in', async () => {
    const { page, calls } = await openLogin();
    await click(page.querySelector('button.login-register'));
    expect(page.querySelector('#signup-full-name')).not.toBeNull();

    await type(page.querySelector('#signup-full-name'), 'Emma Rossi');
    await type(page.querySelector('#signup-display-name'), 'Dr. Emma');
    await type(page.querySelector('#signup-role'), 'Speech therapist');
    await type(page.querySelector('#signup-practice'), 'Little Steps');
    await type(page.querySelector('#signup-email'), 'emma@littlesteps.com');
    await type(page.querySelector('#signup-password'), 'a-long-password-1');
    await tick(page.querySelector('#signup-terms'));
    await act(async () => { page.querySelector('form').requestSubmit(); });
    await settle();

    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/auth/register')).toBe(true);
    // the token the backend gave at registration is closed again
    expect(calls).toContainEqual({ method: 'POST', path: '/api/auth/logout', auth: 'Bearer new-account-token' });
    expect(JSON.parse(localStorage.getItem('pip-session'))).toBeNull();
    expect(page.querySelector('#login-email')).not.toBeNull();
    expect(page.querySelector('#signup-full-name')).toBeNull();
  });

  it('opens the Overview after logging in', async () => {
    const { page } = await openLogin();
    await type(page.querySelector('#login-email'), 'emma@littlesteps.com');
    await type(page.querySelector('#login-password'), 'a-long-password-1');
    await act(async () => { page.querySelector('form').requestSubmit(); });
    await settle();

    expect(JSON.parse(localStorage.getItem('pip-session')).token).toBe('login-token');
    expect(page.querySelector('.ov-title')).not.toBeNull(); // the Overview
    expect(page.querySelector('.ov-title').textContent).toContain('Dr. Emma');
  });
});
