import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createActionRunner } from './actions.js';

test('disables dynamically added buttons and preserves disabled state until all actions finish', async () => {
  const firstButton = { disabled: false };
  const alreadyDisabled = { disabled: true };
  const language = { disabled: false };
  const buttons = [firstButton, alreadyDisabled];
  let observer;
  class Observer {
    constructor(callback) { this.callback = callback; observer = this; }
    observe() {}
    disconnect() {}
  }
  const run = createActionRunner({
    document: { querySelectorAll: () => buttons },
    language,
    showError: () => assert.fail('Unexpected error'),
    Observer,
  });
  let releaseFirst;
  const first = run(() => new Promise((resolve) => { releaseFirst = resolve; }), 'failed');
  const newButton = { disabled: false };
  buttons.push(newButton);
  const container = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: () => [newButton],
  };
  observer.callback([{ addedNodes: [container] }]);
  assert.equal(newButton.disabled, true);
  let releaseSecond;
  const second = run(() => new Promise((resolve) => { releaseSecond = resolve; }), 'failed');
  assert.equal(newButton.disabled, true);
  releaseFirst();
  await first;
  assert.equal(firstButton.disabled, true);
  assert.equal(language.disabled, true);
  releaseSecond();
  await second;
  assert.equal(firstButton.disabled, false);
  assert.equal(newButton.disabled, false);
  assert.equal(alreadyDisabled.disabled, true);
  assert.equal(language.disabled, false);
});

test('reports action errors and restores controls', async () => {
  const button = { disabled: false };
  const language = { disabled: false };
  const errors = [];
  const run = createActionRunner({
    document: { querySelectorAll: () => [button] },
    language,
    showError: (...args) => errors.push(args),
    Observer: class { observe() {} disconnect() {} },
  });
  const error = new Error('failed');
  await run(async () => { throw error; }, 'saveFailed');
  assert.deepEqual(errors, [['saveFailed', error]]);
  assert.equal(button.disabled, false);
  assert.equal(language.disabled, false);
});
