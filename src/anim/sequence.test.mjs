import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POSES } from '../poses/index.js';
import { applyOverrides } from '../poses/tunable.js';
import { clipDuration, defineClip, positionAt, sampleClip } from './clip.js';
import { alongPath, headingAt, wrap } from './orientation.js';
import { COMPETITION } from '../scene/dimensions.js';
import {
  bakeSequence, mirrorClip, mirrorPoint, rotateAbout, throughCenter,
  figureDuration, figureOrientation, defineSequence, sequenceToJSON, GAP_METERS,
} from './sequence.js';

const Y = 1.5;
const DEG = 180 / Math.PI;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const line = (id, from, to, poseId = 'hd', heading = [10, 20]) =>
  defineClip({
    id,
    facing: 'fixed',
    waypoints: [
      { t: 0, at: { x: from[0], y: Y, z: from[1] }, poseId, heading: heading[0] },
      { t: 2, at: { x: to[0], y: Y, z: to[1] }, poseId, heading: heading[1] },
    ],
  });

const CLIPS = {
  there: line('there', [0, 0], [0.5, 0]),
  back: line('back', [0.5, 0], [0, 0]),
  far: line('far', [0.5, 0.5], [0, 0]),
  hu: line('hu', [0.5, 0], [0, 0], 'hu'),
  hdhu: defineClip({ id: 'hdhu', waypoints: [
    { t: 0, at: { x: 0.5, y: Y, z: 0 }, poseId: 'hd' },
    { t: 2, at: { x: 0, y: Y, z: 0 }, poseId: 'hu' },
  ] }),
  bare: defineClip({ id: 'bare', waypoints: [
    { t: 0, at: { x: 0.5, y: Y, z: 0 }, poseId: 'hd' },
    { t: 2, at: { x: 0.5, y: Y, z: 0.4 }, poseId: 'hd' },
  ] }),
  unknown: defineClip({ id: 'unknown', waypoints: [
    { t: 0, at: { x: 0.5, y: Y, z: 0 }, poseId: 'nieznana' },
    { t: 2, at: { x: 0, y: Y, z: 0 }, poseId: 'nieznana' },
  ] }),
  dot: defineClip({ id: 'dot', waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }] }),
  loop: defineClip({
    id: 'loop', closed: true,
    waypoints: [
      { t: 0, at: { x: 0, y: Y, z: 0 } },
      { t: 1, at: { x: 0.5, y: Y, z: 0 } },
      { t: 2, at: { x: 0.5, y: Y, z: 0.5 } },
    ],
  }),
};
const solo = (clipId) => ({ count: 1, flyers: [{ clipId, offset: { x: 0, z: 0 }, dt: 0 }] });
const duo = (clipId, dt2, z2 = 0.3) => ({
  count: 2,
  flyers: [
    { clipId, offset: { x: 0, z: 0 }, dt: 0 },
    { clipId, offset: { x: 0, z: z2 }, dt: dt2 },
  ],
});
const FIGS = {
  ...Object.fromEntries(Object.keys(CLIPS).map((k) => [k, solo(k)])),
  ghost: solo('nie-ma-toru'),
  duoThere: duo('there', 0),
  duoLate: duo('there', 0.5),
  duoOnTime: duo('back', 0),
  duoWaits: duo('back', 1),
};
const deps = {
  figureOf: (s) => FIGS[s],
  clipOf: (s) => CLIPS[s],
  orientationAt: (clip, i) => ({ hd: 'head-down', hu: 'head-up' })[clip.waypoints[i]?.poseId] ?? null,
};
const step = (s) => (typeof s === 'string' ? { figure: s } : s);
const bake = (count, ...steps) => bakeSequence({ count, steps: steps.map(step) }, deps);
const strictlyRising = (clip) => clip.waypoints.every((w, i, a) => i === 0 || w.t > a[i - 1].t);
const kinds = (out) => out.warnings.map((w) => w.kind);

test('dwie Figury na styk: jeden tor, czas rośnie, bez ostrzeżeń', () => {
  const out = bake(1, 'there', 'back');
  assert.deepEqual(out.warnings, []);
  assert.equal(out.duration, 4);
  assert.deepEqual(out.starts, [0, 2]);
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.equal(out.flyers[0].clip.waypoints.length, 3); // styk skleja punkt wspólny
});

test('doklejenie przesuwa kolejny krok na koniec poprzedniego (informacja shifted)', () => {
  const out = bake(1, 'there', 'far'); // 'far' nagrany od (0.5, 0.5), 'there' kończy w (0.5, 0)
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(near(ws[1].at.z, 0));
  assert.ok(near(ws[2].at.z, -0.5));
  assert.deepEqual(kinds(out), ['shifted']);
  assert.ok(near(out.warnings[0].detail, 0.5) && out.warnings[0].detail > GAP_METERS);
});

test('przypięty krok zostaje jak nagrany, pokazuje lukę i NIE ucina poprzedniego', () => {
  const out = bake(1, 'there', { figure: 'far', pinned: true });
  const gap = out.warnings.find((w) => w.kind === 'gap');
  assert.ok(gap);
  assert.equal(gap.step, 1);
  assert.ok(near(gap.detail, 0.5));
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(ws.some((w) => near(w.at.x, 0.5) && near(w.at.z, 0) && near(w.t, 2, 1e-2)));
  assert.ok(near(ws.at(-1).at.x, 0));
  assert.ok(strictlyRising(out.flyers[0].clip));
});

test('dolot: luka z lead > 0 to nie ostrzeżenie, a czas się wydłuża', () => {
  const out = bake(1, 'there', { figure: 'far', pinned: true, lead: 1 });
  assert.deepEqual(kinds(out), []);
  assert.deepEqual(out.starts, [0, 3]);
  assert.equal(out.duration, 5);
  assert.ok(strictlyRising(out.flyers[0].clip));
});

test('obrót kroku obraca tor wokół jego startu razem z kursem', () => {
  const [a, b] = bake(1, { figure: 'there', rotate: 90 }).flyers[0].clip.waypoints;
  assert.deepEqual(a.at, { x: 0, y: Y, z: 0 });
  // Azymut atan2(x, z): (0.5, 0) ma 90°, po +90° ma 180° → (0, -0.5).
  assert.ok(near(b.at.x, 0) && near(b.at.z, -0.5));
  assert.ok(near(a.heading, 100) && near(b.heading, 110));
});

test('tor bez jawnego kursu: nie dziedziczy kursu poprzedniego kroku, obrót i lustro go widzą', () => {
  const clip = bake(1, 'there', 'bare').flyers[0].clip;
  assert.equal(headingAt(clip, clip.waypoints.length - 1), 0);
  const turned = bake(1, { figure: 'bare', rotate: 90 }).flyers[0].clip;
  assert.ok(near(headingAt(turned, 0), 90));
  const mirrored = bake(1, { figure: 'bare', mirror: true }).flyers[0].clip;
  assert.ok(near(headingAt(mirrored, 0), wrap(2 * Math.atan2(Math.cos(COMPETITION.startSidelineAngle), Math.sin(COMPETITION.startSidelineAngle)) * DEG)));
});

test('rotateAbout o 360° to tożsamość', () => {
  const back = rotateAbout(CLIPS.there, { x: 0.2, y: Y, z: 0.1 }, 360);
  back.waypoints.forEach((w, i) => {
    assert.ok(near(w.at.x, CLIPS.there.waypoints[i].at.x) && near(w.at.z, CLIPS.there.waypoints[i].at.z));
  });
});

test('„Przez środek": kierunek start→koniec celuje w oś komory', () => {
  const pivot = { x: 0.6, y: Y, z: 0 };
  const rawEnd = { x: 0.6, y: Y, z: 0.5 };
  const clip = rotateAbout(defineClip({ id: 'c', waypoints: [{ t: 0, at: pivot }, { t: 1, at: rawEnd }] }),
    pivot, throughCenter(pivot, rawEnd));
  const end = clip.waypoints[1].at;
  assert.ok(near(end.z, 0) && end.x < pivot.x);
});

test('„Przez środek" nie ma kierunku dla pętli i dla startu na osi', () => {
  assert.equal(throughCenter({ x: 0.6, y: Y, z: 0 }, { x: 0.61, y: Y, z: 0 }), null);
  assert.equal(throughCenter({ x: 0.01, y: Y, z: 0 }, { x: 0.5, y: Y, z: 0 }), null);
});

test('lokalna wersja przypięta gra dokładnie jak zapisana; oryginał nietknięty', () => {
  const local = { 0: { waypoints: [
    { t: 0, at: { x: -0.4, y: Y, z: 0 } },
    { t: 2, at: { x: -0.4, y: Y, z: 0.4 } },
  ] } };
  const out = bake(1, 'there', { figure: 'back', local, pinned: true });
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(near(ws.at(-1).at.z, 0.4) && near(ws.at(-1).at.x, -0.4));
  assert.ok(kinds(out).includes('gap'));
  assert.ok(near(CLIPS.back.waypoints[0].at.x, 0.5));
  assert.equal(out.placements[1], null);
  assert.ok(near(out.stepClips[1][0].waypoints[1].at.z, 0.4));
});

test('odpięta lokalna wersja dokleja się, kształt zostaje', () => {
  const local = { 0: { waypoints: [
    { t: 0, at: { x: -0.4, y: Y, z: 0 } },
    { t: 2, at: { x: -0.4, y: Y, z: 0.4 } },
  ] } };
  const ws = bake(1, 'there', { figure: 'back', local }).flyers[0].clip.waypoints;
  assert.ok(near(ws[1].at.x, 0.5) && near(ws[1].at.z, 0));
  assert.ok(near(ws[2].at.x, 0.5) && near(ws[2].at.z, 0.4));
});

test('lokalna wersja tylko dla flyera 0 — flyer 1 leci Torem z biblioteki ze swoim szykiem', () => {
  const local = { 0: { waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }, { t: 2, at: { x: 0.5, y: Y, z: 0 } }] } };
  const out = bake(2, { figure: 'duoThere', local, pinned: true });
  assert.ok(near(out.flyers[1].clip.waypoints[0].at.z, 0.3));
});

test('orientacja: niezgodność na styku per flyer, nieznana przerywa sprawdzanie', () => {
  const out = bake(1, 'there', 'hu');
  assert.deepEqual(kinds(out), ['orientation']);
  assert.equal(out.warnings[0].detail, 'head-down → head-up');
  assert.equal(out.warnings[0].flyer, 0);
  // hd → nieznana → hd: brak fałszywego alarmu przy kroku 3.
  assert.ok(!kinds(bake(1, 'there', 'unknown', 'there')).includes('orientation'));
});

test('szyk Figury przesuwa się razem z liderem (x i z)', () => {
  const out = bake(2, 'duoOnTime', 'duoOnTime');
  const a = out.flyers[0].clip.waypoints.at(-1).at;
  const b = out.flyers[1].clip.waypoints.at(-1).at;
  assert.ok(near(b.x - a.x, 0) && near(b.z - a.z, 0.3));
});

test('lustro kroku w bake: oba flyery odbite, szyk też', () => {
  const plain = bake(2, 'duoThere').flyers.map((f) => f.clip.waypoints[1].at);
  const mirrored = bake(2, { figure: 'duoThere', mirror: true }).flyers.map((f) => f.clip.waypoints[1].at);
  mirrored.forEach((m, i) => {
    const want = mirrorPoint(plain[i]);
    assert.ok(near(m.x, want.x) && near(m.z, want.z));
  });
});

test('flyer z dt nie zdąży → late, dokańcza krok', () => {
  const out = bake(2, 'duoLate', 'duoOnTime');
  const late = out.warnings.find((w) => w.kind === 'late');
  assert.equal(late.flyer, 1);
  assert.ok(near(late.detail, 0.5));
  assert.ok(strictlyRising(out.flyers[1].clip));
  assert.equal(out.duration, 4.5);
});

test('flyer czeka na swoje dt → idle i naprawdę stoi w miejscu', () => {
  const out = bake(2, 'duoOnTime', 'duoWaits');
  const idle = out.warnings.find((w) => w.kind === 'idle');
  assert.equal(idle.flyer, 1);
  assert.ok(near(idle.detail, 1));
  const clip = out.flyers[1].clip;
  const at = positionAt(clip, 2);
  for (const t of [2.25, 2.5, 2.75]) {
    const p = positionAt(clip, t);
    assert.ok(near(p.x, at.x, 1e-6) && near(p.z, at.z, 1e-6), `t=${t}`);
  }
});

test('brakująca Figura, brakujący Tor i zły count to missing wskazujący miejsce kroku', () => {
  const out = bake(1, 'there', 'nie-ma', 'back');
  assert.deepEqual(kinds(out), ['missing']);
  assert.deepEqual(out.starts, [0, 2, 2]);
  assert.equal(out.warnings[0].at, 2);
  assert.equal(out.duration, 4);
  assert.deepEqual(kinds(bake(1, 'there', 'ghost', 'back')), ['missing']);
  assert.equal(bake(1, 'duoOnTime').warnings[0].kind, 'missing');
});

test('Tor z jednym waypointem nie psuje czasu', () => {
  const out = bake(1, 'dot', 'there', 'dot');
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.ok(out.flyers[0].clip.waypoints.every((w) => Number.isFinite(w.at.x)));
});

test('pętla w Sekwencji rozwija się raz i wraca na start', () => {
  const out = bake(1, 'loop', 'there');
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.equal(out.flyers[0].clip.closed, false);
  assert.equal(out.starts[1], 3); // 2 s + średnie przęsło powrotu 1 s
  assert.deepEqual(ws[3].at, { x: 0, y: Y, z: 0 });
});

test('outside: za szybą i pod siatką, ale nie tuż przy szybie', () => {
  const local = (x, y) => ({ 0: { waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }, { t: 2, at: { x, y, z: 0 } }] } });
  const warn = (x, y) => bake(1, { figure: 'there', local: local(x, y), pinned: true }).warnings.find((w) => w.kind === 'outside');
  assert.equal(warn(2.2, Y).where, 'wall');
  assert.equal(warn(0, -0.2).where, 'net');
  assert.equal(warn(0.9, Y), undefined);
});

test('pusta Sekwencja daje stojący tor na flyera', () => {
  const out = bake(2);
  assert.equal(out.flyers.length, 2);
  assert.equal(out.duration, 0);
});

test('punkt na płaszczyźnie Sideline zostaje w miejscu', () => {
  const a = COMPETITION.startSidelineAngle;
  const m = mirrorPoint({ x: Math.cos(a) * 0.7, y: Y, z: Math.sin(a) * 0.7 });
  assert.ok(near(m.x, Math.cos(a) * 0.7) && near(m.z, Math.sin(a) * 0.7));
});

test('podwójne lustro to tożsamość, także kursu', () => {
  const twice = mirrorClip(mirrorClip(CLIPS.there, () => 30), () => 30);
  twice.waypoints.forEach((w, i) => {
    const o = CLIPS.there.waypoints[i];
    assert.ok(near(w.at.x, o.at.x) && near(w.at.z, o.at.z) && near(w.heading, o.heading));
  });
});

test('lustro: kurs po odbiciu = kurs wzdłuż odbitego toru (dowolny przód pozy)', () => {
  const raw = defineClip({ id: 'r', waypoints: [
    { t: 0, at: { x: 0.1, y: Y, z: -0.2 } }, { t: 1, at: { x: 0.4, y: Y, z: 0.3 } }] });
  for (const f of [0, 180, 37]) {
    const src = alongPath(raw, { frontOf: () => f });
    const want = alongPath(mirrorClip(raw), { frontOf: () => f }).waypoints[0].heading;
    assert.ok(near(wrap(mirrorClip(src, () => f).waypoints[0].heading - want), 0, 1e-6), `przód ${f}`);
  }
});

test('lustro: inface zostaje inface', () => {
  for (const f of [0, 90, 30]) {
    const p = { x: 0.4, y: Y, z: -0.2 };
    const h = Math.atan2(-p.x, -p.z) * DEG - f;
    const m = mirrorClip({ waypoints: [{ t: 0, at: p, heading: h }] }, () => f).waypoints[0];
    const want = Math.atan2(-m.at.x, -m.at.z) * DEG - f;
    assert.ok(near(wrap(m.heading - want), 0, 1e-6), `przód ${f}`);
  }
});

test('lustro odwraca kierunek krążenia', () => {
  const turn = (ws) => {
    const [a, b, c] = ws.map((w) => w.at);
    return Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  };
  assert.equal(turn(mirrorClip(CLIPS.loop).waypoints), -turn(CLIPS.loop.waypoints));
});

test('czas Figury = max(dt + długość toru); orientacja wejścia i wyjścia', () => {
  assert.equal(figureDuration(FIGS.duoLate, deps.clipOf), 2.5);
  assert.deepEqual(figureOrientation(FIGS.hdhu, deps.clipOf, deps.orientationAt),
    { entry: 'head-down', exit: 'head-up' });
});

test('defineSequence: domyślne pola kroku, złe dane odrzucone', () => {
  const good = { waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }] };
  const [a, b] = defineSequence({ id: 's', count: 1, steps: [{ figure: 'a' }, { figure: 'b', local: { 0: good }, pinned: true }] }).steps;
  assert.deepEqual(a, { figure: 'a', mirror: false, pinned: false, rotate: 0, lead: 0 });
  assert.equal(b.pinned, true);
  assert.deepEqual(b.local, { 0: good });
  assert.throws(() => defineSequence({ id: 's', count: 2, steps: [{}] }), /figure/);
  assert.throws(() => defineSequence({ id: 's', count: 3, steps: [{ figure: 'a' }] }), /count/);
  assert.throws(() => defineSequence({ id: 's', count: 1, steps: [{ figure: 'a', lead: -1 }] }), /lead/);
  assert.throws(() => defineSequence({ id: 's', count: 1, steps: [{ figure: 'a', local: { 0: {} } }] }));
  const rewind = { waypoints: [{ t: 1, at: good.waypoints[0].at }, { t: 1, at: good.waypoints[0].at }] };
  assert.throws(() => defineSequence({ id: 's', count: 1, steps: [{ figure: 'a', local: { 0: rewind } }] }));
  assert.throws(() => defineSequence({ id: 's', count: 1, steps: [{ figure: 'a', local: { 1: good } }] }), /count/);
});

test('sequenceToJSON przenosi meta, bez meta nie dokłada klucza', () => {
  const meta = { source: { video: 'lot.mp4' } };
  assert.deepEqual(sequenceToJSON({ id: 's', count: 1, steps: [{ figure: 'a' }], meta }).meta, meta);
  assert.equal('meta' in sequenceToJSON({ id: 's', count: 1, steps: [{ figure: 'a' }] }), false);
});

test('sequenceToJSON zapisuje tylko pola różne od domyślnych', () => {
  const json = sequenceToJSON({ id: 's', count: 1, steps: [{ figure: 'a' }, { figure: 'b', mirror: true, rotate: 30, lead: 1 }] });
  assert.deepEqual(json.steps, [{ figure: 'a' }, { figure: 'b', mirror: true, rotate: 30, lead: 1 }]);
});

test('Tor z filmu w Sekwencji obraca ciało tak samo jak sam', () => {
  const file = new URL('../../server/library/film-drafts/2026-12-23-snake/S-2_head-down-switching-snake.clips.json', import.meta.url);
  const clip = defineClip(JSON.parse(readFileSync(file, 'utf8'))[0]);
  const baseOf = (id) => POSES.find((p) => p.id === id);
  const poses = new Map();
  const poseOf = (_, i, w = _.waypoints[i]) => {
    const key = JSON.stringify([w.poseId, w.tune]);
    if (!poses.has(key)) poses.set(key, w.tune ? applyOverrides(baseOf(w.poseId), w.tune) : baseOf(w.poseId));
    return poses.get(key);
  };
  const { flyers } = bakeSequence({ count: 1, steps: [{ figure: 's', pinned: true }] }, { figureOf: () => solo('s'), clipOf: () => clip });
  const start = clip.waypoints[0].t;
  for (let t = 0; t <= clipDuration(clip); t += 0.05) {
    const [alone, baked] = [sampleClip(clip, start + t, null, { poseOf }), sampleClip(flyers[0].clip, t, null, { poseOf })];
    assert.ok(alone.orientation.angleTo(baked.orientation) < 1e-3, `${t.toFixed(2)} s: ${(alone.orientation.angleTo(baked.orientation) * DEG).toFixed(0)}°`);
  }
});
