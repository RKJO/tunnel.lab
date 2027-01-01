import test from 'node:test';
import assert from 'node:assert/strict';
import { figureTree, sequenceTree } from './libraryTree.js';
import { sectionIndex } from './sections.js';

const fig = (id, group, count = 1, disciplines = []) => ({ id, group, count, disciplines });
/** Drzewo jako linie „pula/way/grupa: id”. */
const paths = (nodes, at = '') =>
  nodes.flatMap((n) => (n.kids ? paths(n.kids, `${at}${n.name}/`) : [`${at}${n.name}: ${n.rows.map((r) => r.id).join(' ')}`]));

const section = sectionIndex({});

test('Figury: działy, w dyscyplinach liczba osób od najmniejszej, grupy w kolejności lotu', () => {
  const tree = figureTree([
    fig('v4', 'vertical', 4),
    fig('snake', 'snake', 1),
    fig('wej', 'entry', 1, ['dynamic']),
    fig('roll', 'transition'),
    { ...fig('lay', 'skill'), label: 'Back layout' },
    fig('salto', 'skill'),
    fig('fsB', 'block', 2, ['fs']),
    fig('vfsA', 'random', 4, ['vfs']),
    fig('obca', 'nie-ma-takiej'),
  ], section);
  assert.deepEqual(paths(tree), [
    'Podstawy/Tranzycje: roll',
    'Podstawy/Salta i obroty: salto',
    'Podstawy/Dowolna: obca',
    'Freefly/Layouty, orbity i inne: lay',
    'Dynamic/Solo/Wejście, przejścia, wyjście: wej',
    'Dynamic/Solo/Snake: snake',
    'Dynamic/4-way/Vertical: v4',
    'FS/2-way/Bloki: fsB',
    'VFS/4-way/Randomy: vfsA',
  ]);
  assert.equal(tree[2].size, 3);
});

test('Sekwencje: te same działy, bez działu decydują Figury w środku', () => {
  const figures = [fig('s1', 'snake', 2), fig('roll', 'transition')];
  const tree = sequenceTree([
    { id: 'r4', count: 4, disciplines: ['fs'] },
    { id: 'n', count: 1, disciplines: ['static'] },
    { id: 'solo', count: 1, disciplines: ['dynamic'] },
    { id: 'gen', count: 2, steps: [{ figure: 's1' }] },
    { id: 'lekcja', count: 1, steps: [{ figure: 'roll' }] },
  ], sectionIndex({ figures }));
  assert.deepEqual(paths(tree), ['Podstawy: n lekcja', 'Dynamic/Solo: solo', 'Dynamic/2-way: gen', 'FS/4-way: r4']);
});

test('plan bez rekordów stoi za rekordami swojej grupy, a liczba mówi „zrobione / wszystkie”', () => {
  const [dynamic] = figureTree([{ ...fig('K1', 'snake', 1, ['dynamic']), todo: true }, fig('snake', 'snake', 1)], section);
  assert.deepEqual(paths([dynamic]), ['Dynamic/Solo/Snake: snake K1']);
  assert.equal(dynamic.size, '1 / 2');
});
