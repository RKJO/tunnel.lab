/**
 * Orientacja klatki: dziedziczenie i scalanie osi.
 *
 * Bez sceny i bez three.js — to czysta arytmetyka na danych toru.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bodyAt } from './orientation.js';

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
