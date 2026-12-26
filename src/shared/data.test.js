import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listAll } from './data.js';

test('reads every page without repeating the last row', async () => {
  const rows = Array.from({ length: 501 }, (_, id) => ({ id }));
  const result = await listAll(() => {
    let last = -1;
    return {
      order() { return this; },
      limit() { return this; },
      gt(key, value) { assert.equal(key, 'id'); last = value; return this; },
      then(resolve) { resolve({ data: rows.filter((row) => row.id > last).slice(0, 500) }); },
    };
  }, 'id');
  assert.deepEqual(result, rows);
});
