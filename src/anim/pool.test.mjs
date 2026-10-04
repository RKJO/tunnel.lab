import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CODES, DRAW, drawRounds } from './pool.js';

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
