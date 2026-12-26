import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGroups } from './groups.js';

const token = '12345678-1234-4123-8123-123456789abc';

function invitationBackend(invitation, insertError = null, existing = null) {
  return {
    from(table) {
      if (table === 'group_invitations') {
        return {
          select: () => ({
            eq: (field, value) => {
              assert.equal(field, 'id');
              assert.equal(value, token);
              return { maybeSingle: async () => ({ data: invitation }) };
            },
          }),
        };
      }
      assert.equal(table, 'group_memberships');
      return {
        insert: async ({ group_id }) => {
          assert.equal(group_id, invitation.group_id);
          return { error: insertError };
        },
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: existing }) }),
        }),
      };
    },
  };
}

test('joins the group identified by a valid invitation', async () => {
  const groups = createGroups({}, (value) => {
    assert.equal(value, token);
    return invitationBackend({ group_id: 'group-1' });
  });
  assert.equal(await groups.join(token), 'group-1');
});

test('rejects malformed or unavailable invitations', async () => {
  const groups = createGroups({}, () => invitationBackend(null));
  await assert.rejects(groups.join('bad-token'), /INVITATION_INVALID/);
  await assert.rejects(groups.join(token), /INVITATION_INVALID/);
});

test('accepts an existing membership but surfaces other insert failures', async () => {
  const failure = new Error('insert failed');
  const alreadyJoined = createGroups({}, () =>
    invitationBackend({ group_id: 'group-1' }, failure, { group_id: 'group-1' }));
  assert.equal(await alreadyJoined.join(token), 'group-1');

  const rejected = createGroups({}, () => invitationBackend({ group_id: 'group-1' }, failure));
  await assert.rejects(rejected.join(token), failure);
});
