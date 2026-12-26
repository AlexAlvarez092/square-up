import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from './auth.js';

test('sign-in, session restoration and sign-out use the backend', async () => {
  let session = null;
  const auth = createAuth({
    auth: {
      getSession: async () => ({ data: { session } }),
      signIn: { email: async ({ email, password }) => {
        assert.equal(password, 'test-password');
        session = { user: { email } };
        return { data: { session } };
      } },
      signOut: async () => {
        session = null;
        return { error: null };
      },
    },
  });

  assert.equal(await auth.session(), null);
  await auth.signIn('person@example.com', 'test-password');
  assert.equal((await auth.session()).user.email, 'person@example.com');
  await auth.signOut();
  assert.equal(await auth.session(), null);
});

test('sign-up passes the verification callback and propagates errors', async () => {
  const failure = new Error('registration failed');
  const auth = createAuth({
    auth: {
      signUp: { email: async (details) => {
        assert.deepEqual(details, {
          email: 'person@example.com',
          password: 'test-password',
          name: 'Person',
          callbackURL: 'https://app.example.com',
        });
        return { error: failure };
      } },
    },
  });

  await assert.rejects(auth.signUp('Person', 'person@example.com', 'test-password', 'test-password', 'https://app.example.com'), failure);
});

test('rejects mismatched passwords without sending a sign-up request', async () => {
  let called = false;
  const auth = createAuth({ auth: { signUp: { email: async () => { called = true; } } } });
  await assert.rejects(
    auth.signUp('Person', 'person@example.com', 'first-password', 'other-password', 'https://app.example.com'),
    /PASSWORD_MISMATCH/,
  );
  assert.equal(called, false);
});

test('changing password passes both passwords and propagates errors', async () => {
  const failure = new Error('wrong password');
  const auth = createAuth({ auth: { changePassword: async (details) => {
    assert.deepEqual(details, { currentPassword: 'old-password', newPassword: 'new-password' });
    return { error: failure };
  } } });
  await assert.rejects(auth.changePassword('old-password', 'new-password', 'new-password'), failure);
});

test('rejects mismatched new passwords without changing the password', async () => {
  let called = false;
  const auth = createAuth({ auth: { changePassword: async () => { called = true; } } });
  await assert.rejects(auth.changePassword('old-password', 'new-password', 'other-password'), /PASSWORD_MISMATCH/);
  assert.equal(called, false);
});
