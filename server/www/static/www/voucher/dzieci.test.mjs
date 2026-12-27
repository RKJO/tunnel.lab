import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAW } from './dzieci.js';

const NAMES = ['Jó', 'Mia', 'Zosia', 'Aleksandra', 'Ola i Staś', 'Józefina Róża', 'Żółć', 'ĄĆĘŁŃÓŚŹŻ', 'Lecimy!', "O'Neil-Ża", 'Wolfgang Amadeusz Mozart i cała rodzina'];
const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

test('każde imię mieści się na karcie i nie psuje rysunku', () => {
  for (const [design, draw] of Object.entries(DRAW))
    for (const name of NAMES) {
      const svg = draw(name);
      assert.ok(svg.length > 500, `${design} ${name}: pusto`);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${design} ${name}`);
      assert.ok(!svg.includes('<text'), `${design} ${name}: litery spoza zestawu`);
    }
});

test('imię superbohatera leży na pelerynie', () => {
  for (const name of NAMES) {
    const d = DRAW.bohater(name).match(/d="([^"]+)"/g).at(-1);
    const n = numbers(d);
    for (let i = 0; i < n.length; i += 2) {
      const [x, y] = [n[i], n[i + 1]];
      assert.ok(y > 10 && x > 90 + (y - 66) * 1.01 && x < 647 - (y - 66) * 0.615, `${name}: ${x},${y}`);
    }
  }
});

test('dzieci mieszczą się nad literami i ich nie zasłaniają', () => {
  // 187 to najwyższe miejsce dziecka stojącego na głowie: niżej kartka spychałaby je na litery.
  for (const name of [...NAMES, 'Łucja', 'Natalia', 'Żaneta', 'Józef', 'Mia'])
    assert.ok(+DRAW.litery(name).match(/litery-glowa.*?translate\([^,]+,([\d.]+)/)[1] > 187.1, name);
});

test('imię spoza zestawu liter jest tekstem, a nie znacznikami', () => {
  for (const draw of Object.values(DRAW))
    for (const name of ['Софія', 'Šárka', '<img src=x>', '🙂']) {
      const svg = draw(name);
      assert.ok(svg.includes('<text') && !svg.includes('Софія') && !svg.includes('<img'), name);
    }
});
