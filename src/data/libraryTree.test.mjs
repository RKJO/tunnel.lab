import test from 'node:test';
import assert from 'node:assert/strict';
import { figureTree, sequenceTree } from './libraryTree.js';

const fig = (id, group, count = 1, disciplines = []) => ({ id, group, count, disciplines });
/** Drzewo jako linie „pula/way/grupa: id”. */
const paths = (nodes, at = '') =>
  nodes.flatMap((n) => (n.kids ? paths(n.kids, `${at}${n.name}/`) : [`${at}${n.name}: ${n.rows.map((r) => r.id).join(' ')}`]));

test('Figury: pule, liczba flyerów od najmniejszej, grupy w kolejności lotu', () => {
  const tree = figureTree([
    fig('v4', 'vertical', 4),
    fig('snake', 'snake', 1),
    fig('wej', 'entry', 1, ['dynamic']),
    fig('roll', 'transition'),
    fig('salto', 'skill'),
    fig('fsB', 'block', 2, ['fs']),
    fig('vfsA', 'random', 4, ['vfs']),
    fig('obca', 'nie-ma-takiej'),
  ]);
  assert.deepEqual(paths(tree), [
    'Nauka/Tranzycje: roll',
    'Nauka/Salta, layouty i orbity: salto',
    'Nauka/Dowolna: obca',
    'Dynamic Speed/Solo/Wejście, przejścia, wyjście: wej',
    'Dynamic Speed/Solo/Snake: snake',
    'Dynamic Speed/4-way/Vertical: v4',
    'Formation Skydiving/2-way/Bloki: fsB',
    'Vertical Formation Skydiving/4-way/Randomy: vfsA',
  ]);
  assert.equal(tree[1].size, 3);
});

test('Sekwencje: Nauka i Rundy, w środku n-way', () => {
  const tree = sequenceTree([
    { id: 'r4', count: 4, disciplines: ['fs'] },
    { id: 'n', count: 1, disciplines: ['static'] },
    { id: 'r2', count: 2, disciplines: ['dynamic'] },
  ]);
  assert.deepEqual(paths(tree), ['Nauka/1-way: n', 'Rundy/2-way: r2', 'Rundy/4-way: r4']);

  // Bez działu: rundą jest ta, która leci Figury z puli zawodów.
  const bare = sequenceTree(
    [
      { id: 'gen', count: 2, steps: [{ figure: 's1' }] },
      { id: 'lekcja', count: 1, steps: [{ figure: 'roll' }] },
    ],
    [fig('s1', 'snake', 2), fig('roll', 'transition')]
  );
  assert.deepEqual(paths(bare), ['Nauka/1-way: lekcja', 'Rundy/2-way: gen']);
});

test('plan bez rekordów stoi za rekordami swojej grupy, a liczba mówi „zrobione / wszystkie”', () => {
  const [dynamic] = figureTree([{ ...fig('K1', 'snake', 1, ['dynamic']), todo: true }, fig('snake', 'snake', 1)]);
  assert.deepEqual(paths([dynamic]), ['Dynamic Speed/Solo/Snake: snake K1']);
  assert.equal(dynamic.size, '1 / 2');
});
