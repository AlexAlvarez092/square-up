import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAmountAndRate } from './money-input.js';

test('validates payment and expense amounts and uses the group currency rate', () => {
  assert.deepEqual(readAmountAndRate('12,50', 'EUR', 'EUR', ''), { amount: 1250n, rate: 100n });
  assert.deepEqual(readAmountAndRate('12.50', 'USD', 'EUR', '1.25'), { amount: 1250n, rate: 125n });
  assert.throws(() => readAmountAndRate('0', 'EUR', 'EUR', ''), /INVALID_AMOUNT/);
  assert.throws(() => readAmountAndRate('1', 'USD', 'EUR', '0'), /INVALID_AMOUNT/);
  assert.throws(() => readAmountAndRate('1', 'USD', 'EUR', ''), /INVALID_AMOUNT/);
});
