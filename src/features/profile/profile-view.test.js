import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfileView } from './profile-view.js';
import { createTestRunner, installDom } from '../../test-support/dom.js';

test('saves a profile and refreshes the account initial', async (context) => {
  const elements = installDom(context, '/profile');
  elements.avatar.files = [];
  const runner = createTestRunner();
  const calls = [];
  const notifications = [];
  createProfileView({
    elements,
    auth: () => ({ session: async () => ({ user: { id: 'a' } }) }),
    profiles: () => ({ update: async (...args) => {
      calls.push(args);
      return { display_name: 'Bea', avatar: null };
    } }),
    session: () => ({ user: { id: 'a', name: 'Ana' } }),
    run: runner.run, notify: (...args) => notifications.push(args),
    showError: () => assert.fail('Unexpected error'), validateForm: () => true,
  });
  elements['profile-name'].value = 'Bea';
  elements['profile-form'].listeners.submit({ preventDefault() {}, currentTarget: elements['profile-form'] });
  await runner.finish();
  assert.deepEqual(calls, [['a', 'Bea', undefined]]);
  assert.equal(elements['account-initial'].textContent, 'B');
  assert.deepEqual(notifications, [['profileSaved', 'success']]);
});
