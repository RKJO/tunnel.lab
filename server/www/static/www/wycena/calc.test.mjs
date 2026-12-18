import test from 'node:test';
import assert from 'node:assert/strict';
import { num, flights, option, bestIndex, zl } from './calc.js';

// Cennik Rafała 7.12: pakiet 2 h = 4300 zł, krócej 2730 zł/h, coaching 800 zł/h, z coachingiem 550 zł / 10 min.
const R = { coachHour: 800, coached10: 550, tunnelHour: 2730, packageHours: 2, packagePrice: 4300 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
const opt = (h, mode, people = 8) => option({ people, minutes: (h * 60) / people, flightLen: 0, mode }, R);

test('osobno: pakiet 2 h + coaching', () => {
  const o = opt(2, 'separate');
  assert.equal(o.parts.time, 4300);
  assert.equal(o.parts.coaching, 1600);
  assert.equal(o.gross, 5900);
  assert.equal(o.cost, 4300);
  assert.equal(o.profit, 1600);
  assert.equal(o.pkg, true);
  assert.equal(o.minutes, 15);
});

test('osobno: krócej niż pakiet po stawce standardowej', () => {
  const a = opt(1.5, 'separate');
  assert.equal(a.parts.time, 4095);
  assert.equal(a.parts.coaching, 1200);
  assert.equal(a.gross, 5295);
  assert.equal(a.pkg, false);
  const b = opt(1, 'separate');
  assert.equal(b.gross, 3530);
});

test('z coachingiem: 550 zł / 10 min, zysk po koszcie tunelu', () => {
  const a = opt(2, 'coached');
  assert.equal(a.gross, 6600);
  assert.equal(a.profit, 2300);
  assert.equal(a.parts, null);
  near(opt(1.5, 'coached').profit, 855);
  near(opt(1, 'coached').profit, 570);
});

test('powyżej pakietu stawka pakietu za godzinę', () => {
  assert.equal(opt(3, 'separate').parts.time, 6450);
});

test('loty z resztą i zła długość', () => {
  assert.deepEqual(flights(12, 5), { count: 3, full: 2, rest: 2 });
  assert.equal(flights(10, 0).count, 0);
});

test('przecinek, puste pole i zero osób', () => {
  assert.equal(num('35,8'), 35.8);
  assert.equal(num(''), 0);
  const o = option({ people: 0, minutes: 10, flightLen: 5, mode: 'coached' }, R);
  assert.equal(o.gross, 0);
  assert.equal(o.perMinute, 0);
  assert.equal(o.perPerson, 0);
});

test('najkorzystniejsza: najtańsza minuta, remis → więcej minut', () => {
  assert.equal(bestIndex([opt(1, 'separate'), opt(2, 'separate'), opt(2, 'coached')]), 1);
  assert.equal(bestIndex([opt(1, 'coached'), opt(2, 'coached')]), 1);
  assert.equal(bestIndex([]), -1);
});

test('format złotych', () => {
  assert.equal(zl(2200).replace(/ | /g, ' '), '2 200,00 zł');
});

test('tuż pod progiem pakiet tańszy niż minuty po stawce: koszt nie skacze w dół na progu', () => {
  const a = opt(1.9, 'coached', 4); // 1,9 h po 2730 zł = 5187 zł > pakiet 4300 zł
  assert.equal(a.cost, 4300);
  assert.equal(a.pkg, true);
  assert.ok(a.cost <= opt(2, 'coached', 4).cost);
});
