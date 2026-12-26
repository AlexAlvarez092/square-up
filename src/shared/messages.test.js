import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserLanguage, preferredLanguage } from './messages.js';

test('uses the first supported browser language and falls back to English', () => {
  assert.equal(browserLanguage(['fr-FR', 'es-ES', 'en-US']), 'es');
  assert.equal(browserLanguage(['en-GB', 'es']), 'en');
  assert.equal(browserLanguage(['fr']), 'en');
});

test('uses a supported saved language before the browser preference', () => {
  assert.equal(preferredLanguage('en', ['es-ES']), 'en');
  assert.equal(preferredLanguage('invalid', ['es-ES']), 'es');
  assert.equal(preferredLanguage(null, ['fr']), 'en');
  assert.equal(preferredLanguage('toString', ['es']), 'es');
});
