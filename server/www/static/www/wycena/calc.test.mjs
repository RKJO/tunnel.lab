import test from 'node:test';
import assert from 'node:assert/strict';
import { num, flights, option, bestIndex, zl } from './calc.js';

const R = { coachHour: 800, time10: 450, coached10: 550, costMin: 39, vat: 23, taxMode: 'ryczalt', taxRate: 8.5 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);

test('z coachingiem: kwoty z makiety', () => {
  const o = option({ people: 4, minutes: 10, flightLen: 5, mode: 'coached' }, R);
  assert.equal(o.gross, 2200);
  near(o.net, 1788.62);
  near(o.vatAmount, 411.38);
  assert.equal(o.perPerson, 550);
  assert.equal(o.perMinute, 55);
  assert.deepEqual(o.flights, { count: 2, full: 2, rest: 0 });
  assert.equal(o.parts, null);
});

test('osobno: czas + coaching', () => {
  const o = option({ people: 4, minutes: 15, flightLen: 5, mode: 'separate' }, R);
  assert.equal(o.parts.time, 2700);
  assert.equal(o.parts.coaching, 800);
  assert.equal(o.parts.coachHours, 1);
  assert.equal(o.gross, 3500);
  near(o.net, 2845.53);
});

test('koszt, zysk i podatek', () => {
  const o = option({ people: 4, minutes: 10, flightLen: 5, mode: 'coached' }, R);
  assert.equal(o.cost, 1560);
  near(o.costNet, 1268.29);
  near(o.profitBeforeTax, 520.33);
  near(o.tax, 152.03);
  near(o.profit, 368.3);
  const l = option({ people: 4, minutes: 10, flightLen: 5, mode: 'coached' }, { ...R, taxMode: 'liniowy', taxRate: 19 });
  near(l.tax, 98.86);
});

test('ręczne godziny coachingu', () => {
  const o = option({ people: 4, minutes: 15, flightLen: 5, mode: 'separate', coachHours: 1.5 }, R);
  assert.equal(o.parts.coaching, 1200);
});

test('loty z resztą i zła długość', () => {
  assert.deepEqual(flights(12, 5), { count: 3, full: 2, rest: 2 });
  assert.equal(flights(10, 0).count, 0);
});

test('przecinek, puste pole i zero osób', () => {
  assert.equal(num('35,8'), 35.8);
  assert.equal(num(''), 0);
  assert.equal(num('abc'), 0);
  const o = option({ people: 0, minutes: 10, flightLen: 5, mode: 'coached' }, R);
  assert.equal(o.gross, 0);
  assert.equal(o.perMinute, 0);
  assert.equal(o.perPerson, 0);
});

test('najkorzystniejsza: najtańsza minuta, remis → więcej minut', () => {
  const opts = [
    option({ people: 4, minutes: 10, flightLen: 5, mode: 'coached' }, R),
    option({ people: 4, minutes: 15, flightLen: 5, mode: 'coached' }, R),
    option({ people: 4, minutes: 15, flightLen: 5, mode: 'separate' }, R),
  ];
  assert.equal(bestIndex(opts), 1);
  assert.equal(bestIndex([]), -1);
  assert.equal(bestIndex([option({ people: 0, minutes: 10, flightLen: 5, mode: 'coached' }, R)]), -1);
});

test('format złotych', () => {
  assert.equal(zl(2200).replace(/ | /g, ' '), '2 200,00 zł');
});
