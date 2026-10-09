import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip, posesAt } from '../anim/clip.js';
import { ORIENTATIONS } from '../poses/schema.js';
import {
  CLOUD_COLUMN,
  CLOUD_R,
  DEFAULT_SCENERY,
  FALL_KMH,
  LIGHT_MAX,
  LIGHT_MIN,
  PRESETS,
  TEMPO_MAX,
  TEMPO_MIN,
  carryLoops,
  cloudLayout,
  edgeFade,
  fallAt,
  fallSpeed,
  fallTable,
  leadSpeed,
  normalizeScenery,
  sunDirection,
  wrapY,
} from './sky.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const HEX = /^#[0-9a-f]{6}$/i;
const clip2 = defineClip({ id: 'k', waypoints: [
  { t: 0, at: { x: 0, y: 1, z: 0 } }, { t: 2, at: { x: 1, y: 1, z: 0 } }] });

test('każdy preset ma komplet pól w sensownych zakresach', () => {
  assert.deepEqual(Object.keys(PRESETS), ['noon', 'sunset', 'overcast']);
  for (const [key, p] of Object.entries(PRESETS)) {
    assert.equal(typeof p.label, 'string', key);
    assert.ok(p.sun.elevation > 0 && p.sun.elevation < 90, key);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) {
      assert.ok(Number.isFinite(p.sky[k]) && p.sky[k] >= 0, `${key}.sky.${k}`);
    }
    assert.match(p.light.color, HEX);
    assert.ok(p.light.intensity > 0);
    assert.match(p.hemi.sky, HEX);
    assert.match(p.hemi.ground, HEX);
    assert.match(p.fog.color, HEX);
    assert.ok(p.fog.near > 10 && p.fog.near < p.fog.far, `${key}: flyer (<10 m) bez mgły`);
    assert.ok(Number.isInteger(p.clouds.count) && p.clouds.count > 0);
    assert.match(p.clouds.tint, HEX);
    assert.ok(p.clouds.opacity > 0 && p.clouds.opacity <= 1);
    assert.ok(p.ground.colors.length >= 3 && p.ground.colors.every((c) => HEX.test(c)));
  }
});

test('normalizeScenery: śmieci i stare zapisy → wartości domyślne, tempo przycięte', () => {
  assert.deepEqual(normalizeScenery(null), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery(42), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery('sky'), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery({ kind: 'sky', preset: 'storm', tempo: 'x' }, { sky: true }), {
    kind: 'sky', preset: 'noon', tempo: DEFAULT_SCENERY.tempo, hall: DEFAULT_SCENERY.hall, light: 1 });
  assert.deepEqual(normalizeScenery({ kind: 'sky', preset: 'sunset', tempo: 0.4 }, { sky: true }), {
    kind: 'sky', preset: 'sunset', tempo: 0.4, hall: DEFAULT_SCENERY.hall, light: 1,
});
  // Światło w Tunelu: stary zapis bez pola → 100%, śmieci → 100%, poza zakresem → przycięte.
  assert.equal(normalizeScenery({ hall: 'wood' }).light, 1);
  assert.equal(normalizeScenery({ light: 'x' }).light, 1);
  assert.equal(normalizeScenery({ light: 1.5 }).light, 1.5);
  assert.equal(normalizeScenery({ light: 9 }).light, LIGHT_MAX);
  assert.equal(normalizeScenery({ light: 0 }).light, LIGHT_MIN);
  // Niebo schowane (2026-10-08): bez flagi `sky` zapisany `kind: 'sky'` wraca do Tunelu — nikt nie zostaje
  // w Niebie bez przycisku powrotu; z flagą zostaje.
  assert.equal(normalizeScenery({ kind: 'sky' }).kind, 'tunnel');
  assert.equal(normalizeScenery({ kind: 'sky' }, { sky: true }).kind, 'sky');
  assert.equal(normalizeScenery({ tempo: 5 }).tempo, TEMPO_MAX);
  // Hala: stary zapis bez pola i śmieci → deski; każda z trzech wartości przechodzi.
  assert.equal(normalizeScenery({ kind: 'tunnel' }).hall, 'wood');
  assert.equal(normalizeScenery({ hall: 'marble' }).hall, 'wood');
  for (const hall of ['wood', 'concrete', 'none']) assert.equal(normalizeScenery({ hall }).hall, hall);
  assert.equal(normalizeScenery({ tempo: 0 }).tempo, TEMPO_MIN);
  // `toString` z prototypu to nie preset.
  assert.equal(normalizeScenery({ preset: 'toString' }).preset, 'noon');
});

test('sunDirection: wektor jednostkowy, 90° to zenit, 0°/0° to +Z', () => {
  for (const p of Object.values(PRESETS)) close(Math.hypot(...sunDirection(p.sun)), 1);
  close(sunDirection({ elevation: 90, azimuth: 123 })[1], 1);
  const [x, y, z] = sunDirection({ elevation: 0, azimuth: 0 });
  close(x, 0); close(y, 0); close(z, 1);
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

test('wrapY zawsze w [−h/2, h/2), także dla ujemnych; edgeFade 1 w środku, 0 na krańcu', () => {
  close(wrapY(0, 10), 0);
  close(wrapY(5, 10), -5);
  close(wrapY(-5, 10), -5);
  close(wrapY(-6, 10), 4);
  for (let y = -1000; y < 1000; y += 7.3) {
    const w = wrapY(y, CLOUD_COLUMN);
    assert.ok(w >= -CLOUD_COLUMN / 2 && w < CLOUD_COLUMN / 2, String(y));
  }
  close(edgeFade(0, 160), 1);
  close(edgeFade(50, 160), 1);
  close(edgeFade(80, 160), 0);
  assert.ok(edgeFade(-79, 160) < 0.1);
  assert.ok(edgeFade(70, 160) > edgeFade(75, 160));
});

test('cloudLayout: deterministyczny, poza strefą flyera, w kolumnie', () => {
  const a = cloudLayout(96, 7);
  assert.equal(a.length, 96);
  assert.deepEqual(cloudLayout(96, 7), a);
  assert.notDeepEqual(cloudLayout(96, 8), a);
  for (const c of a) {
    const r = Math.hypot(c.x, c.z);
    assert.ok(r >= CLOUD_R[0] - 1e-9 && r <= CLOUD_R[1] + 1e-9, `r=${r}`);
    assert.ok(c.size / 2 <= r - 2 + 1e-9, `chmura zachodzi na flyera: r=${r}, size=${c.size}`);
    assert.ok(c.y0 >= -CLOUD_COLUMN / 2 && c.y0 < CLOUD_COLUMN / 2);
    assert.ok([0, 1, 2].includes(c.variant));
  }
});

test('carryLoops: pętla dokłada drogę całego okrążenia, przewijanie i eksport nie', () => {
  const opts = { duration: 4, total: 22, looping: true, exporting: false };
  assert.equal(carryLoops(0, 3.98, 0.01, opts), 22); // zawinięcie pętli → chmury płyną dalej
  assert.equal(carryLoops(22, 3.98, 0.01, opts), 44);
  assert.equal(carryLoops(22, 3, 2.5, opts), 22); // krótkie przewinięcie wstecz — bez dokładki
  assert.equal(carryLoops(22, 3.98, 0.01, { ...opts, looping: false }), 22); // bez pętli (pauza, scrub)
  assert.equal(carryLoops(44, 1, 1.03, { ...opts, exporting: true }), 0); // film zawsze od zera
  assert.equal(carryLoops(0, 0, 0, { ...opts, duration: 0 }), 0); // statyczna Pozycja
});
