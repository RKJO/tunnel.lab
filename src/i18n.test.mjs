import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN } from './i18n/en.js';
import { langOf, translate } from './i18n.js';

const root = dirname(fileURLToPath(import.meta.url));
const sources = readdirSync(root, { recursive: true })
  .filter((f) => /\.(js|jsx)$/.test(f) && !f.startsWith('i18n'))
  .map((f) => readFileSync(join(root, f), 'utf8'))
  .join('\n');
// `t('…')` wszędzie, w App.jsx pod nazwą `tx` (tam `t` to Tor).
const used = new Set([...sources.matchAll(/\b(?:t|tx)\('([^']*)'\)/g)].map((m) => m[1]));

test('każdy napis playera ma wpis po angielsku', () => {
  assert.deepEqual([...used].filter((k) => !(k in EN)), []);
});

test('w słowniku nie ma wpisów, których nikt nie woła', () => {
  assert.deepEqual(Object.keys(EN).filter((k) => !used.has(k)), []);
});

test('angielski tylko z lang=en, a brak wpisu zostawia polski', () => {
  assert.equal(langOf('?pose=x&player=1'), 'pl');
  assert.equal(langOf('?pose=x&lang=en'), 'en');
  assert.equal(translate('Niebo', 'en'), 'Sky');
  assert.equal(translate('Niebo', 'pl'), 'Niebo');
  assert.equal(translate('Nie ma takiego', 'en'), 'Nie ma takiego');
});
