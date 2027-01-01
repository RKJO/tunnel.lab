import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrawingSync } from './drawingSync.js';

const d = (t, ...items) => ({ t, items });
const settle = () => new Promise((done) => setImmediate(done));

test('zapisuje tylko zmienione klatki, a skasowaną pustą', async () => {
  const sent = [];
  const sync = createDrawingSync(async (key, drawing) => sent.push([key, drawing]));
  sync.change('clips/a', [d(1, 'x'), d(2, 'y'), d(3, 'z')], [d(1, 'x'), d(2, 'y2')]);
  await settle();
  assert.deepEqual(sent, [['clips/a', d(2, 'y2')], ['clips/a', d(3)]]);
});

test('zerwana sieć: klatka czeka, wraca sama i nie ginie przy ponownym wczytaniu', async () => {
  const sent = [];
  const states = [];
  let down = true;
  let again;
  const sync = createDrawingSync(
    async (_, drawing) => {
      if (down) throw new TypeError('sieć');
      sent.push(drawing);
    },
    (s) => states.push(s),
    { later: (fn) => (again = fn) }
  );
  sync.change('a', [], [d(1, 'x')]);
  await settle();
  assert.equal(states.at(-1), 'waiting');
  assert.deepEqual(sync.merge('a', [d(0.5, 'q'), d(1, 'stary')]), [d(0.5, 'q'), d(1, 'x')]);
  assert.deepEqual(sync.merge('b', [d(1, 'inny')]), [d(1, 'inny')]);
  sync.change('a', [d(1, 'x')], [d(1, 'x', 'y')]);
  await settle();
  down = false;
  await again();
  assert.deepEqual(sent, [d(1, 'x', 'y')]);
  assert.equal(states.at(-1), 'saved');
});

test('nowsza wersja w trakcie zapisu też dochodzi', async () => {
  const sent = [];
  const gates = [];
  const sync = createDrawingSync((_, drawing) => new Promise((ok) => gates.push(() => ok(sent.push(drawing)))));
  sync.change('a', [], [d(1, 'x')]);
  sync.change('a', [d(1, 'x')], [d(1, 'x', 'y')]);
  gates[0]();
  await settle();
  gates[1]();
  await settle();
  assert.deepEqual(sent, [d(1, 'x'), d(1, 'x', 'y')]);
});

test('odrzucony przez serwer wypada z kolejki', async () => {
  const states = [];
  const log = console.error;
  console.error = () => {};
  const sync = createDrawingSync(async () => Promise.reject(Object.assign(new Error(), { status: 400 })), (s) => states.push(s));
  sync.change('a', [], [d(1, 'x')]);
  await settle();
  console.error = log;
  assert.equal(states.at(-1), 'refused');
  assert.deepEqual(sync.merge('a', []), []);
});
