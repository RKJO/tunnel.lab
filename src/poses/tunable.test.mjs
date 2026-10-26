import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNABLE, TUNABLE_GROUPS } from './tunable.js';

const part = (label) => TUNABLE_GROUPS.find((g) => g.label === label);
// Kolumny partii: nazwa -> kąty w kolejności wyświetlania.
const columns = (label) => {
  const out = new Map();
  for (const c of part(label).controls) out.set(c.col ?? label, [...(out.get(c.col ?? label) ?? []), c.path]);
  return out;
};

test('partie: Ciało, Tors, Głowa i ramiona, Biodra i nogi', () => {
  assert.deepEqual(
    TUNABLE_GROUPS.map((g) => g.label),
    ['Ciało', 'Tors', 'Głowa i ramiona', 'Biodra i nogi']
  );
});

test('Tors: łuk, skręty i skłony, każdy w osobnej kolumnie, kręgi góra → środek → dół', () => {
  const cols = columns('Tors');
  assert.deepEqual([...cols.keys()], ['Łuk pleców', 'Skręty pleców', 'Skłony w bok']);
  for (const [angle, name] of [['arch', 'Łuk pleców'], ['twist', 'Skręty pleców'], ['sideBend', 'Skłony w bok']]) {
    assert.deepEqual(cols.get(name), [
      `joints.spineUpper.${angle}`,
      `joints.spineMid.${angle}`,
      `joints.spineLower.${angle}`,
    ]);
  }
});

test('Głowa i ramiona: cztery kolumny po trzy suwaki, głowa: góra-dół, na boki, przechylenie', () => {
  const cols = columns('Głowa i ramiona');
  assert.deepEqual([...cols.keys()], ['Głowa', 'Barki i łokcie', 'Ramiona', 'Nadgarstki']);
  assert.ok([...cols.values()].every((paths) => paths.length === 3));
  assert.deepEqual(cols.get('Głowa'), ['joints.head.pitch', 'joints.head.turn', 'joints.head.tilt']);
});

test('żaden kąt nie zginął przy podziale na partie', () => {
  // 9 pleców + 3 głowa + 2 barki + 3 ramiona + 1 łokieć + 3 nadgarstek + 3 miednica + 3 biodro + 1 kolano + 2 stopa.
  assert.equal(part('Tors').controls.length, 9);
  assert.equal(part('Głowa i ramiona').controls.length, 12);
  assert.equal(part('Biodra i nogi').controls.length, 9);
});

test('pasma normy: norma mieści się w paśmie wysportowanych; kręgi bez pasm (norma jest dla całego odcinka)', () => {
  for (const c of TUNABLE) {
    if (c.group?.startsWith('spine')) {
      assert.equal(c.norm, undefined, `${c.path}: krąg nie ma własnej normy`);
      continue;
    }
    if (!c.norm) continue;
    assert.ok(c.athl, `${c.path}: norma bez pasma wysportowanych`);
    assert.ok(c.norm[0] >= c.athl[0] && c.norm[1] <= c.athl[1], `${c.path}: norma poza pasmem wysportowanych`);
  }
});
