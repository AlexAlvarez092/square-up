import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNotifications } from './notifications.js';

function createContainer() {
  const document = { createElement: () => createElement() };
  function createElement() {
    return {
      ownerDocument: document,
      dataset: {},
      children: [],
      attributes: {},
      listeners: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      append(...children) {
        for (const child of children) child.parent = this;
        this.children.push(...children);
      },
      prepend(child) {
        child.parent = this;
        this.children.unshift(child);
      },
      remove() {
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
      },
      querySelectorAll(selector) {
        const key = selector === '[data-notification-message]' ? 'notificationMessage' : 'notificationClose';
        return this.children.flatMap((child) => child.children.filter((item) => key in item.dataset));
      },
    };
  }
  return createElement();
}

test('stacks newest notifications first, expires each after five seconds, and dismisses on click', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const container = createContainer();
  const notifications = createNotifications(container, () => ({
    first: 'First', second: 'Second', dismissNotification: 'Dismiss',
  }));
  notifications.show('first', 'success');
  context.mock.timers.tick(1000);
  notifications.show('second', 'error');
  assert.deepEqual(container.children.map((item) => item.children[1].textContent), ['Second', 'First']);
  assert.deepEqual(container.children.map((item) => item.attributes.role), ['alert', 'status']);
  context.mock.timers.tick(4000);
  assert.deepEqual(container.children.map((item) => item.children[1].textContent), ['Second']);
  container.children[0].children[2].listeners.click();
  assert.equal(container.children.length, 0);
  context.mock.timers.tick(1000);
  assert.equal(container.children.length, 0);
});

test('updates visible notification text and dismiss labels when the language changes', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const container = createContainer();
  let messages = { short: 'At least {min} characters.', dismissNotification: 'Dismiss' };
  const notifications = createNotifications(container, () => messages);
  notifications.show('short', 'info', { min: 8 });
  messages = { short: 'Minimum: {min}.', dismissNotification: 'Close' };
  notifications.refresh();
  assert.equal(container.children[0].children[1].textContent, 'Minimum: 8.');
  assert.equal(container.children[0].children[2].attributes['aria-label'], 'Close');
});
