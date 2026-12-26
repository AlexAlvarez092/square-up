import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfiles, profileInitial, readAvatar } from './profiles.js';

test('uses the profile name, account name or email for the avatar initial', () => {
  const user = { name: 'Account name', email: 'person@example.com' };
  assert.equal(profileInitial({ display_name: ' María ' }, user), 'M');
  assert.equal(profileInitial(null, user), 'A');
  assert.equal(profileInitial({ display_name: ' ' }, { name: '', email: 'person@example.com' }), 'P');
  assert.throws(() => profileInitial(null, {}), /no name or email/);
});

test('creates a profile from the account name only when none exists', async () => {
  const saved = { display_name: 'Person', avatar: null };
  let existing = null;
  const profiles = createProfiles({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing }) }) }),
      insert: (details) => {
        assert.deepEqual(details, { display_name: 'Person' });
        return { select: () => ({ single: async () => ({ data: saved }) }) };
      },
    }),
  });
  assert.equal(await profiles.getOrCreate({ id: 'user-1', name: ' Person ' }), saved);
  existing = { display_name: 'Changed', avatar: null };
  assert.equal(await profiles.getOrCreate({ id: 'user-1', name: 'Person' }), existing);
});

test('updates the name without replacing an unchanged avatar', async () => {
  let changes;
  const profiles = createProfiles({
    from: () => ({
      update: (data) => {
        changes = data;
        return { eq: (field, id) => {
          assert.equal(field, 'user_id');
          assert.equal(id, 'user-1');
          return { select: () => ({ single: async () => ({ data }) }) };
        } };
      },
    }),
  });
  await profiles.update('user-1', '  New name  ');
  assert.deepEqual(changes, { display_name: 'New name' });
  await profiles.update('user-1', 'Name', 'data:image/png;base64,AA==');
  assert.equal(changes.avatar, 'data:image/png;base64,AA==');
  await assert.rejects(profiles.update('user-1', ' '), /Name is empty/);
});

test('rejects unsupported and oversized avatar files', () => {
  assert.throws(() => readAvatar({ type: 'image/svg+xml', size: 1 }), /AVATAR_TYPE/);
  assert.throws(() => readAvatar({ type: 'image/png', size: 1000001 }), /AVATAR_SIZE/);
});
