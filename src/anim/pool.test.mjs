import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CODES, DRAW, drawRounds, speedRoutine, pickFigure, composeRoutine, routineName } from './pool.js';
import { bakeSequence } from './sequence.js';

// Powtarzalny RNG (LCG): testy nie zależą od Math.random. Iloczyn mieści się w 2^53.
const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
const OPEN = {
  snake: ['S-1', 'S-2', 'S-3', 'S-4', 'S-5', 'S-6'],
  vertical: ['V-1', 'V-2', 'V-3', 'V-4', 'V-5', 'V-6', 'V-7', 'V-8'],
  mixer: ['M-1', 'M-2', 'M-3', 'M-4', 'M-5', 'M-6', 'M-7', 'M-8', 'M-9'],
};
const sorted = (xs) => [...xs].sort();

test('runda: po jednej Figurze z grupy, kolejność Snake → Vertical → Mixer', () => {
  const [r] = drawRounds(OPEN, 1, lcg(1));
  assert.deepEqual(Object.keys(r), DRAW);
  for (const g of DRAW) assert.ok(OPEN[g].includes(r[g]), `${g}: ${r[g]}`);
});

test('worek: Figura nie wraca, dopóki grupa się nie wyczerpie — potem nowy worek (D8)', () => {
  const rounds = drawRounds(OPEN, 18, lcg(7));
  const snakes = rounds.map((r) => r.snake);
  // 6 Snake'ów: rundy 1–6, 7–12 i 13–18 to po jednej permutacji puli.
  for (let k = 0; k < 18; k += 6) assert.deepEqual(sorted(snakes.slice(k, k + 6)), sorted(OPEN.snake));
  // Grupy niezależne: 8 Verticali bez powtórki w rundach 1–8, choć Snake'i zaczęły już drugi worek.
  assert.equal(new Set(rounds.slice(0, 8).map((r) => r.vertical)).size, 8);
});

test('losowanie używa wstrzykniętego RNG i jest nim powtarzalne', () => {
  const low = drawRounds(OPEN, 6, () => 0).map((r) => r.snake);
  const high = drawRounds(OPEN, 6, () => 0.999).map((r) => r.snake);
  assert.notDeepEqual(low, high);
  assert.deepEqual(drawRounds(OPEN, 6, lcg(3)), drawRounds(OPEN, 6, lcg(3)));
});

test('grupa z jedną Figurą i zero rund', () => {
  const one = { snake: ['S-1'], vertical: ['V-1'], mixer: ['M-1'] };
  assert.deepEqual(drawRounds(one, 3, lcg(1)).map((r) => r.snake), ['S-1', 'S-1', 'S-1']);
  assert.deepEqual(drawRounds(OPEN, 0, lcg(1)), []);
});

test('kody Snake/Vertical/Mixer = enum w schema/pool.schema.json', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schema/pool.schema.json', import.meta.url)));
  for (const g of DRAW) {
    assert.deepEqual(
      schema.properties.groups.properties[g].items.enum,
      Object.keys(CODES).filter((c) => CODES[c].group === g)
    );
  }
});

test('każdy Snake ma orientację; przejścia, wejście i wyjście mają swoje grupy', () => {
  for (const [c, v] of Object.entries(CODES)) if (v.group === 'snake') assert.ok(['HD', 'HU'].includes(v.head), c);
  assert.deepEqual(
    ['ENT', 'T-HD-SV', 'T-HU-SV', 'T-M-HD', 'T-M-HU', 'EXIT-HD', 'EXIT-HU'].map((c) => CODES[c].group),
    ['entry', 'transition', 'transition', 'transition', 'transition', 'exit', 'exit']
  );
});

const LINE_BOUND = ['snake', 'vertical', 'mixer', 'exit'];
const fig = (id, code, count, extra = {}) => ({ id, code, count, mine: true, published: false, ...extra });

test('Speed Routine HD: wejście, runda ×3 z przejściami HD, runda 2 w lustrze w całości, wyjście', () => {
  const r = speedRoutine({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' });
  assert.deepEqual(r.map((e) => e.code), [
    'ENT',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'EXIT-HD',
  ]);
  // Lustro: cała runda 2 z przejściem do Snake'a 3 (ustalenie 7); wejście i wyjście bez.
  assert.deepEqual(r.map((e) => e.mirror), [
    false, false, false, false, false, false, true, true, true, true, true, false, false, false, false, false, false,
  ]);
});

test('Snake head-up: przejścia i wyjście HU, żadnego HD (D5, D6)', () => {
  for (const snake of ['S-3', 'S-4', 'S-6']) {
    const codes = speedRoutine({ snake, vertical: 'V-1', mixer: 'M-2' }).map((e) => e.code);
    assert.deepEqual([codes[2], codes[5], codes[15], codes[16]], ['T-HU-SV', 'T-M-HU', 'T-M-HU', 'EXIT-HU'], snake);
    assert.ok(!codes.some((c) => c.includes('HD')), snake);
  }
});

test('nieznany Snake → wyjątek zamiast cichej złej trasy', () => {
  assert.throws(() => speedRoutine({ snake: 'V-1', vertical: 'V-1', mixer: 'M-1' }), /Snake/);
});

test('dobór Figury: własna przed opublikowaną cudzą; cudza nieopublikowana i inny count się nie liczą (D9)', () => {
  const theirs = fig('s1-katalog', 'S-1', 2, { mine: false, published: true });
  const mine = fig('s1-moja', 'S-1', 2);
  const hidden = fig('s1-ukryta', 'S-1', 2, { mine: false, published: false });
  assert.equal(pickFigure([theirs, mine], 'S-1', 2), mine);
  assert.equal(pickFigure([hidden, theirs], 'S-1', 2), theirs);
  assert.equal(pickFigure([hidden], 'S-1', 2), null);
  assert.equal(pickFigure([fig('s1-4', 'S-1', 4)], 'S-1', 2), null);
});

test('kod porównany bez wielkości liter, spacji i myślników (D9)', () => {
  assert.equal(pickFigure([fig('a', 's1', 2)], 'S-1', 2)?.id, 'a');
  assert.equal(pickFigure([fig('b', 'T HD SV', 2)], 'T-HD-SV', 2)?.id, 'b');
  assert.equal(pickFigure([fig('c', '', 2)], 'S-1', 2), null);
  assert.equal(pickFigure([fig('d', 'T-HU-SV', 2)], 'T-HD-SV', 2), null);
});

test('ułożenie: Figury po slugu, brakujące jako KOD, przypięcia wg grupy kodu, lustro rundy 2 (D10, D11)', () => {
  const entries = speedRoutine({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' });
  const formations = [fig('wejscie-2', 'ENT', 2), fig('s1-2', 'S-1', 2), fig('s1-4', 'S-1', 4)];
  const { steps, missing } = composeRoutine(entries, 2, formations);
  assert.equal(steps.length, 17);
  assert.deepEqual(steps.slice(0, 3).map((s) => s.figure), ['wejscie-2', 's1-2', 'T-HD-SV']);
  assert.deepEqual(steps[0], { figure: 'wejscie-2', mirror: false, pinned: false, rotate: 0, lead: 0 });
  assert.deepEqual(steps.map((s) => s.pinned), entries.map((e) => LINE_BOUND.includes(CODES[e.code].group)));
  assert.deepEqual(steps.map((s) => s.mirror), entries.map((e) => e.mirror));
  assert.deepEqual(missing, ['T-HD-SV', 'V-3', 'M-5', 'T-M-HD', 'EXIT-HD']);
});

test('Sekwencja z samych braków piecze się bez wyjątku — każdy brak wskazuje swoje miejsce', () => {
  const { steps, missing } = composeRoutine(speedRoutine({ snake: 'S-3', vertical: 'V-1', mixer: 'M-2' }), 4, []);
  assert.equal(missing.length, 7);
  const baked = bakeSequence({ count: 4, steps }, { figureOf: () => null, clipOf: () => null });
  assert.deepEqual(baked.warnings.map((w) => [w.kind, w.step]), steps.map((_, k) => ['missing', k]));
  assert.equal(baked.duration, 0);
  assert.equal(baked.flyers.length, 4);
});

test('nazwa ułożonej Sekwencji jak w specu Sekwencji', () => {
  assert.equal(routineName({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' }, 2), 'Speed D2W: S-1 / V-3 / M-5');
  assert.equal(routineName({ snake: 'S-3', vertical: 'V-7', mixer: 'M-2' }, 4), 'Speed D4W: S-3 / V-7 / M-2');
});
