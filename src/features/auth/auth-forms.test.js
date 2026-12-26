import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerAuthForms } from './auth-forms.js';
import { createTestRunner, installDom } from '../../test-support/dom.js';

test('signs in and preserves an invitation in the sign-up callback', async (context) => {
  const elements = installDom(context, '/login');
  globalThis.window.location.origin = 'https://app.example.com';
  globalThis.window.location.href = 'https://app.example.com/login?invite=token';
  const previousFormData = globalThis.FormData;
  globalThis.FormData = class {
    constructor(form) { this.data = form.data; }
    [Symbol.iterator]() { return Object.entries(this.data)[Symbol.iterator](); }
  };
  context.after(() => { globalThis.FormData = previousFormData; });
  const runner = createTestRunner();
  const calls = [];
  const notifications = [];
  let sessions = 0;
  registerAuthForms({
    elements,
    auth: () => ({
      signIn: async (...args) => calls.push(['signIn', ...args]),
      signUp: async (...args) => calls.push(['signUp', ...args]),
    }),
    navigate: () => {}, showSession: async () => { sessions += 1; }, clearSession: () => {},
    closeAccountMenu: () => {}, run: runner.run, notify: (...args) => notifications.push(args),
    validateForm: () => true,
  });
  const submit = (id) => elements[id].listeners.submit({ preventDefault() {}, currentTarget: elements[id] });
  elements['login-form'].data = { email: 'person@example.com', password: 'password' };
  submit('login-form');
  await runner.finish();
  assert.deepEqual(calls[0], ['signIn', 'person@example.com', 'password']);
  assert.equal(sessions, 1);
  elements['signup-form'].data = {
    name: ' Ana ', email: 'ana@example.com', password: 'password', confirmPassword: 'password',
  };
  submit('signup-form');
  await runner.finish();
  assert.deepEqual(calls[1], [
    'signUp', 'Ana', 'ana@example.com', 'password', 'password', 'https://app.example.com/?invite=token',
  ]);
  assert.deepEqual(notifications, [['signedIn', 'success'], ['verifyEmail', 'info']]);
});
