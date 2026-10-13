import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip, posesAt } from '../anim/clip.js';
import { ORIENTATIONS } from '../poses/schema.js';
import {
  DEFAULT_SCENERY,
  FALL_KMH,
  LIGHT_MAX,
  LIGHT_MIN,
  SKY_BOTTOM,
  SKY_TOP,
  WRAP_FADE_M,
  altitudeAt,
  carryLoops,
  fallAt,
  fallSpeed,
  fallTable,
  leadSpeed,
  normalizeScenery,
  skyLevel,
  yawed,
} from './sky.js';
import { supportsBitmaps } from './sky/bitmaps.js';
import { boundsBox, gunzipIfNeeded, parseTerrain } from './sky/terrain.js';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const clip2 = defineClip({ id: 'k', waypoints: [
  { t: 0, at: { x: 0, y: 1, z: 0 } }, { t: 2, at: { x: 1, y: 1, z: 0 } }] });

test('normalizeScenery: śmieci i stare zapisy → wartości domyślne', () => {
  assert.deepEqual(normalizeScenery(null), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery(42), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery('sky'), DEFAULT_SCENERY);
  // Stary zapis proceduralnego Nieba (preset, tempo): pola znikają, sceneria zostaje.
  assert.deepEqual(normalizeScenery({ kind: 'sky', preset: 'sunset', tempo: 0.4 }), {
    kind: 'sky', hall: DEFAULT_SCENERY.hall, light: 1, clouds: true });
  // Światło w Tunelu: stary zapis bez pola → 100%, śmieci → 100%, poza zakresem → przycięte.
  assert.equal(normalizeScenery({ hall: 'wood' }).light, 1);
  assert.equal(normalizeScenery({ light: 'x' }).light, 1);
  assert.equal(normalizeScenery({ light: 1.5 }).light, 1.5);
  assert.equal(normalizeScenery({ light: 9 }).light, LIGHT_MAX);
  assert.equal(normalizeScenery({ light: 0 }).light, LIGHT_MIN);
  // Niebo bez blokady (cofnięta 2026-10-11): zapisany `kind: 'sky'` zostaje, nieznany rodzaj wraca do Tunelu.
  assert.equal(normalizeScenery({ kind: 'sky' }).kind, 'sky');
  assert.equal(normalizeScenery({ kind: 'moon' }).kind, 'tunnel');
  // Hala: stary zapis bez pola i śmieci → deski; każda z trzech wartości przechodzi.
  assert.equal(normalizeScenery({ kind: 'tunnel' }).hall, 'wood');
  assert.equal(normalizeScenery({ hall: 'marble' }).hall, 'wood');
  for (const hall of ['wood', 'concrete', 'none']) assert.equal(normalizeScenery({ hall }).hall, hall);
  // `toString` z prototypu to nie hala.
  assert.equal(normalizeScenery({ hall: 'toString' }).hall, 'wood');
  // Chmury: stary zapis bez pola → włączone, false zostaje, śmieci (nie boolean) → włączone.
  assert.equal(normalizeScenery({ kind: 'tunnel' }).clouds, true);
  assert.equal(normalizeScenery({ clouds: false }).clouds, false);
  assert.equal(normalizeScenery({ clouds: true }).clouds, true);
  for (const clouds of ['false', 0, null, 1, {}]) assert.equal(normalizeScenery({ clouds }).clouds, true);
});

test('altitudeAt: 4000 → 1000 m w pętli, przygaszenie tylko wokół zawinięcia, start czysty', () => {
  const span = SKY_TOP - SKY_BOTTOM;
  assert.deepEqual(altitudeAt(0), { alt: SKY_TOP, fade: 0 }); // film zaczyna bez mgły
  close(altitudeAt(1500).alt, 2500);
  close(altitudeAt(1500).fade, 0);
  close(altitudeAt(span - 0.01).alt, SKY_BOTTOM + 0.01);
  assert.ok(altitudeAt(span - 0.01).fade > 0.999); // tuż przed zawinięciem tło jest samą mgłą…
  close(altitudeAt(span).alt, SKY_TOP);
  close(altitudeAt(span).fade, 1); // …i tuż po nim też, więc skoku o 3 km nie widać
  close(altitudeAt(span - WRAP_FADE_M).fade, 0);
  close(altitudeAt(span + WRAP_FADE_M).fade, 0);
  close(altitudeAt(span - WRAP_FADE_M / 2).fade, 0.5);
  close(altitudeAt(2 * span + 700).alt, SKY_TOP - 700);
  for (let m = 0; m < 3 * span; m += 37) {
    const { alt, fade } = altitudeAt(m);
    assert.ok(alt > SKY_BOTTOM && alt <= SKY_TOP && fade >= 0 && fade <= 1, String(m));
  }
});

test('yawed: obrót wokół pionu jak w three.js; 0° nic nie zmienia, 90° niesie +Z na +X', () => {
  assert.deepEqual(yawed([1, 2, 3], 0), [1, 2, 3]);
  const [x, y, z] = yawed([0, 5, 1], 90);
  close(x, 1); close(y, 5); close(z, 0);
  const back = yawed(yawed([0.3, 0.6, -0.7], 37), -37);
  close(back[0], 0.3); close(back[1], 0.6); close(back[2], -0.7);
});

test('skyLevel: programowy WebGL → soft, telefon → lite, reszta → full', () => {
  assert.equal(skyLevel('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', false), 'soft');
  assert.equal(skyLevel('llvmpipe (LLVM 15.0.7, 256 bits)', true), 'soft');
  assert.equal(skyLevel('ANGLE (Intel, Mesa Intel(R) Xe Graphics (TGL GT2), OpenGL 4.6)', false), 'full');
  assert.equal(skyLevel('Apple GPU', true), 'lite');
  assert.equal(skyLevel(undefined, false), 'full');
});

test('parseTerrain: nagłówek, pozycje i indeksy z bufora; zły rozmiar to błąd, nie cicha pusta siatka', () => {
  const buf = new ArrayBuffer(8 + 3 * 12 + 3 * 4);
  new Uint32Array(buf, 0, 2).set([3, 3]);
  new Float32Array(buf, 8, 9).set([0, 800, 0, 100, 810, 0, 0, 805, 100]);
  new Uint32Array(buf, 8 + 36, 3).set([0, 2, 1]);
  const { positions, index } = parseTerrain(buf);
  assert.deepEqual([...positions], [0, 800, 0, 100, 810, 0, 0, 805, 100]);
  assert.deepEqual([...index], [0, 2, 1]);
  assert.throws(() => parseTerrain(buf.slice(0, buf.byteLength - 4)), /nie pasuje/);
  assert.throws(() => parseTerrain(new ArrayBuffer(4)), /nagłówek/);
  // UV z pozycji: lewy górny róg zasięgu to (0, 0), prawy dolny (1, 1) — przed odwróceniem `v` w shaderze.
  const [x0, z0, sx, sz] = boundsBox({ xMin: -100, xMax: 300, zMin: -50, zMax: 150 });
  close((300 - x0) * sx, 1); close((150 - z0) * sz, 1); close((-100 - x0) * sx, 0); close((-50 - z0) * sz, 0);
});


test('gunzipIfNeeded: gz z dysku rozpakowuje się do surowego .bin; parseTerrain daje to samo', async () => {
  const dir = new URL('../../public/sky/podhale/', import.meta.url);
  const raw = readFileSync(new URL('terrain-soft.bin', dir));
  const gz = readFileSync(new URL('terrain-soft.bin.gz', dir));
  assert.deepEqual([gz[0], gz[1]], [0x1f, 0x8b]);
  const out = await gunzipIfNeeded(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength));
  assert.equal(Buffer.compare(Buffer.from(out), raw), 0);
  const a = parseTerrain(out);
  const b = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  assert.deepEqual(a.index, b.index);
  assert.deepEqual(a.positions, b.positions);
});

test('gunzipIfNeeded: bufor bez nagłówka gzip wraca bez zmian (ta sama referencja)', async () => {
  const buf = new Uint8Array([0x00, 0x01, 0x02, 0x03]).buffer;
  assert.equal(await gunzipIfNeeded(buf), buf);
  const small = new Uint8Array([0x1f]).buffer;
  assert.equal(await gunzipIfNeeded(small), small);
  const inner = gzipSync(Buffer.from('abc'));
  const out = await gunzipIfNeeded(inner.buffer.slice(inner.byteOffset, inner.byteOffset + inner.byteLength));
  assert.equal(Buffer.from(out).toString(), 'abc');
});

test('FALL_KMH pokrywa każdą orientację; fallSpeed interpoluje i ma belly na nieznane', () => {
  for (const o of ORIENTATIONS) assert.ok(FALL_KMH[o] > 0, o);
  close(fallSpeed('belly', 'head-down', 0), 200 / 3.6);
  close(fallSpeed('belly', 'head-down', 1), 280 / 3.6);
  close(fallSpeed('belly', 'head-down', 0.5), 240 / 3.6);
  close(fallSpeed(undefined, null, 0.3), 200 / 3.6);
  close(fallSpeed('belly', 'back', 7), 210 / 3.6); // frac poza [0, 1] przycięty
});

test('posesAt: Pozycje końców przęsła i postęp, jak sampleClip', () => {
  const poseOf = (c, i) => ({ id: `p${i}` });
  const { a, b, frac } = posesAt(clip2, 0.5, null, { poseOf });
  assert.equal(a.id, 'p0');
  assert.equal(b.id, 'p1');
  close(frac, 0.25);
  const one = defineClip({ id: 'one', waypoints: [{ t: 0, at: { x: 0, y: 1, z: 0 } }] });
  const fixed = { id: 'stała' };
  assert.deepEqual(posesAt(one, 3, fixed), { a: fixed, b: fixed, frac: 0 });
});

test('leadSpeed: orientacja z Pozycji waypointów, dt lidera, brak Pozycji → belly', () => {
  const poses = [{ orientation: 'belly' }, { orientation: 'head-down' }];
  const speed = leadSpeed({ clip: clip2, dt: 0, pose: null, poseOf: (c, i) => poses[i] });
  close(speed(1), 240 / 3.6);
  const late = leadSpeed({ clip: clip2, dt: 1, pose: null, poseOf: (c, i) => poses[i] });
  close(late(1), 200 / 3.6); // w chwili 1 lider z dt=1 jest dopiero na starcie
  const bare = leadSpeed({ clip: clip2, pose: null, poseOf: () => null });
  close(bare(1), 200 / 3.6);
  const legacy = leadSpeed({ clip: clip2, pose: { category: 'sit' }, poseOf: null });
  close(legacy(1), 250 / 3.6); // stara kategoria `sit` = head-up
});

test('fallTable/fallAt: całka prędkości, przycięcie poza zakresem, zerowy zakres', () => {
  const flat = fallTable(() => 10, 1, 3);
  close(fallAt(flat, 1), 0);
  close(fallAt(flat, 2), 10);
  close(fallAt(flat, 3), 20);
  close(fallAt(flat, 0), 0); // przed startem (przewijanie wstecz)
  close(fallAt(flat, 9), 20); // po końcu
  const ramp = fallTable((t) => t, 0, 2);
  close(fallAt(ramp, 1), 0.5, 1e-9); // trapezy dokładne dla liniowej prędkości
  close(fallAt(ramp, 2), 2, 1e-9);
  close(fallAt(ramp, 1.05), 0.55125, 2e-3); // między węzłami — interpolacja liniowa (0,5525)
  const odd = fallTable(() => 1, 0, 0.25); // zakres niepodzielny przez krok
  close(fallAt(odd, 0.25), 0.25);
  const none = fallTable(() => 5, 2, 2);
  close(fallAt(none, 2), 0);
  close(fallAt(none, 10), 0);
});

test('carryLoops: pętla dokłada drogę całego okrążenia, przewijanie i eksport nie', () => {
  const opts = { duration: 4, total: 22, looping: true, exporting: false };
  assert.equal(carryLoops(0, 3.98, 0.01, opts), 22); // zawinięcie pętli → flyer spada dalej
  assert.equal(carryLoops(22, 3.98, 0.01, opts), 44);
  assert.equal(carryLoops(22, 3, 2.5, opts), 22); // krótkie przewinięcie wstecz — bez dokładki
  assert.equal(carryLoops(22, 3.98, 0.01, { ...opts, looping: false }), 22); // bez pętli (pauza, scrub)
  assert.equal(carryLoops(44, 1, 1.03, { ...opts, exporting: true }), 0); // film zawsze od zera
  assert.equal(carryLoops(0, 0, 0, { ...opts, duration: 0 }), 0); // statyczna Pozycja
});

test('supportsBitmaps: Chrome i nowe Safari/Firefox tak; Safari < 17, Firefox < 98, brak createImageBitmap nie', () => {
  const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
  const safari = (v) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Safari/605.1.15`;
  const firefox = (v) => `Mozilla/5.0 (X11; Linux x86_64; rv:${v}.0) Gecko/20100101 Firefox/${v}.0`;
  const chromeIos = (os) =>
    `Mozilla/5.0 (iPhone; CPU iPhone OS ${os}_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1`;
  assert.equal(supportsBitmaps(chrome, true), true);
  assert.equal(supportsBitmaps(android, true), true); // „Safari” w napisie Chrome nie robi z niego Safari
  assert.equal(supportsBitmaps(safari('16.6'), true), false);
  assert.equal(supportsBitmaps(safari('17.0'), true), true);
  assert.equal(supportsBitmaps(firefox(97), true), false);
  assert.equal(supportsBitmaps(firefox(98), true), true);
  assert.equal(supportsBitmaps(chromeIos(16), true), false); // silnik Safari: liczy się wersja systemu
  assert.equal(supportsBitmaps(chromeIos(17), true), true);
  assert.equal(supportsBitmaps('Mozilla/5.0 AppleWebKit/605.1.15 Safari/604.1', true), false); // bez wersji → zapas
  for (const ua of [chrome, safari('17.0'), firefox(98)]) assert.equal(supportsBitmaps(ua, false), false);
});
