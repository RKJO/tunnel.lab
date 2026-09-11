/**
 * Orientacja klatki: dziedziczenie i scalanie osi.
 *
 * Bez sceny i bez three.js — to czysta arytmetyka na danych toru.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { aimAtAxis, alongPath, bodyAt } from './orientation.js';

const at = { x: 0, y: 1.2, z: 0 };
const clip = {
  keys: [
    { t: 0, at },
    { t: 1, at, body: { pitch: 90, yaw: 0, roll: 0 } },
    { t: 2, at },
    { t: 3, at, body: { yaw: 45 } },
    { t: 4, at, body: { pitch: -90, yaw: 0, roll: 0 } },
  ],
};

test('orientacja obowiazuje od swojej klatki w przod', () => {
  assert.equal(bodyAt(clip, 1).pitch, 90);
  assert.equal(bodyAt(clip, 2).pitch, 90);
  assert.equal(bodyAt(clip, 4).pitch, -90);
});

// Kontrola negatywna: dziedziczenie idzie WYLACZNIE w przod. Bez tego regula wyzej
// przechodzilaby takze rezolwerowi, ktory bierze pierwsza lepsza wartosc z toru.
test('klatka przed pierwszym punktem zmiany nie ma orientacji', () => {
  assert.equal(bodyAt(clip, 0), null);
});

/*
 * Sedno: punkt zmiany bywa CZESCIOWY. Carving rusza samym `yaw` i nie ma prawa
 * przy okazji wyzerowac pochylenia, ktore obowiazuje od wczesniejszej klatki.
 */
test('czesciowa zmiana scala sie z odziedziczonymi osiami', () => {
  const k3 = bodyAt(clip, 3);
  assert.equal(k3.yaw, 45, 'wlasna os wygrywa');
  assert.equal(k3.pitch, 90, 'pochylenie zostaje odziedziczone');
  assert.equal(k3.roll, 0);
});

// Kontrola negatywna do powyzszego: gdyby scalanie szlo w zla strone, dalsza
// klatka nadpisywalaby blizsza i `yaw` wrocilby do zera.
test('blizsza klatka wygrywa nad dalsza', () => {
  assert.equal(bodyAt({ keys: [
    { t: 0, at, body: { yaw: 10 } },
    { t: 1, at, body: { yaw: 20 } },
  ] }, 1).yaw, 20);
});

test('tor bez zadnej orientacji nie zmysla wartosci', () => {
  assert.equal(bodyAt({ keys: [{ t: 0, at }] }, 0), null);
});

/*
 * Rozkladanie katow wzdluz toru.
 *
 * Przelot po okregu glowa do srodka to PELNE 360 stopni w yaw na okrazenie,
 * a nie cztery razy ten sam kat. Sumujemy najkrotsze kroki, bo katy sie zawijaja.
 */
const step = (a, b) => ((b - a + 540) % 360) - 180;
const circleKeys = (n, radius = 0.8) =>
  Array.from({ length: n }, (_, i) => ({
    t: i,
    at: {
      x: Math.cos((i / n) * 2 * Math.PI) * radius,
      y: 1.5,
      z: Math.sin((i / n) * 2 * Math.PI) * radius,
    },
  }));

test('okrazenie glowa do srodka to pelne 360 stopni w yaw', () => {
  const circle = { closed: true, keys: circleKeys(4) };
  const yaws = aimAtAxis(circle, { from: 0, to: 3 }).keys.map((k) => k.body.yaw);
  const total =
    yaws.reduce((sum, y, i) => (i === 0 ? 0 : sum + step(yaws[i - 1], y)), 0) +
    step(yaws[3], yaws[0]);
  assert.ok(Math.abs(Math.abs(total) - 360) < 1, `pelne okrazenie to 360, wyszlo ${total}`);
});

// Kontrola negatywna: "do sciany" obraca w przeciwna strone niz "do srodka".
test('do sciany jest odwrotnoscia do srodka', () => {
  const circle = { closed: true, keys: [0, 1].map((i) => ({
    t: i, at: { x: i ? -0.8 : 0.8, y: 1.5, z: 0 } })) };
  const inward = aimAtAxis(circle, { from: 0, to: 1 }).keys[0].body.yaw;
  const outward = aimAtAxis(circle, { from: 0, to: 1, away: true }).keys[0].body.yaw;
  // Dokladnie pol obrotu zawija sie raz na +180, raz na -180 — liczy sie odleglosc.
  assert.ok(Math.abs(Math.abs(step(inward, outward)) - 180) < 1);
});

/*
 * Kierunek, nie tylko jego rozklad. Pelne 360 na okrazeniu i pol obrotu miedzy
 * "do srodka" a "do sciany" wychodza TAK SAMO, gdy oba znaki sa odwrocone —
 * czyli gdy flyer patrzy w sciane zamiast w os. Ta regula przybija konwencje:
 * zero patrzy w +Z (`frontAngle`), wiec z punktu (+0.8, 0) os jest w -X.
 */
test('do srodka celuje w os tunelu, nie od niej', () => {
  const clip = { keys: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  assert.equal(aimAtAxis(clip, {}).keys[0].body.yaw, -90);
  assert.equal(aimAtAxis(clip, { away: true }).keys[0].body.yaw, 90);
});

test('zakres nie rusza klatek spoza siebie', () => {
  const circle = { closed: true, keys: circleKeys(4) };
  const aimed = aimAtAxis(circle, { from: 1, to: 2 });
  assert.equal(aimed.keys[0].body, undefined);
  assert.equal(aimed.keys[3].body, undefined);
  assert.ok(aimed.keys[1].body && aimed.keys[2].body);
});

test('rozklad zostawia pitch i roll odziedziczone, rusza sam yaw', () => {
  const clip = { keys: [
    { t: 0, at: { x: 0.8, y: 1.5, z: 0 }, body: { pitch: 90, roll: 30 } },
    { t: 1, at: { x: 0, y: 1.5, z: 0.8 } },
  ] };
  const aimed = aimAtAxis(clip, {});
  assert.equal(aimed.keys[1].body.pitch, 90, 'pochylenie dziedziczy sie dalej');
  assert.equal(aimed.keys[1].body.roll, 30);
  assert.notEqual(aimed.keys[1].body.yaw, aimed.keys[0].body.yaw);
});

test('wzdluz toru bierze kierunek do nastepnej klatki', () => {
  const line = { keys: [
    { t: 0, at: { x: 0, y: 1.5, z: 0 } },
    { t: 1, at: { x: 0, y: 1.5, z: 1 } },
  ] };
  // Zero patrzy w +Z, ta sama konwencja co `frontAngle`.
  assert.ok(Math.abs(alongPath(line, {}).keys[0].body.yaw) < 1e-9);
});

// Kontrola negatywna: brak nastepnej klatki nie zmysla kata.
test('ostatnia klatka toru otwartego zostaje przy odziedziczonym kacie', () => {
  const line = { keys: [
    { t: 0, at: { x: 0, y: 1.5, z: 0 }, body: { yaw: 123 } },
    { t: 1, at: { x: 0, y: 1.5, z: 1 } },
  ] };
  assert.equal(alongPath(line, {}).keys[1].body.yaw, 123);
});

test('zrodlowy tor zostaje nietkniety', () => {
  const circle = { closed: true, keys: circleKeys(4) };
  aimAtAxis(circle, {});
  assert.ok(circle.keys.every((k) => !k.body));
});
