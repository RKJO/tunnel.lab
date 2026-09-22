import { test } from 'node:test';
import assert from 'node:assert/strict';
import { springParams, snapInertia, inertiaStep, SNAP_DISTANCE } from './inertia.js';

const at = (x, y, z) => ({ x, y, z });

function primed(target) {
  return snapInertia({}, target);
}

test('springParams(0) to bajpas — null, bez liczenia', () => {
  assert.equal(springParams(0), null);
  assert.equal(springParams(-1), null);
  const p = springParams(1);
  assert.ok(p.omega > 0 && p.zeta > 0 && p.zeta < 1);
});

test('stały cel: podążacz zbiega do celu z dokładnością 1 mm w 8 s', () => {
  // Okno 3 s pochodziło ze sztywniejszej sprężyny (ω=5, ζ=0.55). Przy ω=3,
  // ζ=0.3 obwiednia gaśnie jak exp(−ζω·t), więc 1 mm wypada koło 7 s —
  // to cena za wynoszenie na łukach, nie regresja. Sedno testu bez zmian:
  // nieruchomy cel ma być DOGONIONY, a nie orbitowany w nieskończoność.
  const state = primed(at(0, 1.5, 0));
  const target = at(0.5, 1.5, 0.3);
  for (let i = 0; i < 480; i++) inertiaStep(state, target, 1 / 60, 1);
  assert.ok(Math.abs(state.x - target.x) < 0.001);
  assert.ok(Math.abs(state.z - target.z) < 0.001);
});

test('skok celu: przestrzelenie ISTNIEJE (pęd) i mieści się w 25–45% skoku', () => {
  // Widełki liczone z ζ: exp(−πζ/√(1−ζ²)) = 37% przy ζ=0.3 (było 13% przy
  // ζ=0.55). Dolna granica pilnuje, żeby ktoś nie dokręcił tłumienia z
  // powrotem i nie zabił wynoszenia, górna — żeby to dalej był lot,
  // a nie postać na gumce.
  const state = primed(at(0, 1.5, 0));
  const target = at(0.5, 1.5, 0);
  let maxX = 0;
  for (let i = 0; i < 240; i++) {
    inertiaStep(state, target, 1 / 60, 1);
    maxX = Math.max(maxX, state.x);
  }
  const over = (maxX - target.x) / 0.5;
  assert.ok(over > 0.25, `przestrzelenie ${over} — za słabe, pęd zanika`);
  assert.ok(over < 0.45, `przestrzelenie ${over} — za mocne, buja jak na gumce`);
});

test('zakręt: podążacz jedzie SZEROKO — średni promień większy niż promień celu', () => {
  // Sedno wymagania właściciela: bezwładność ma WYNOSIĆ na zewnątrz łuku.
  // Filtr 1. rzędu (low-pass) ścina zakręty do środka (promień < R) — pęd
  // układu 2. rzędu wynosi na zewnątrz (promień > R).
  const R = 1;
  const omega = 1.5;
  const state = primed(at(R, 1.5, 0));
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 1200; i++) {
    const t = i / 60;
    inertiaStep(state, at(R * Math.cos(omega * t), 1.5, R * Math.sin(omega * t)), 1 / 60, 1);
    if (t > 10) {
      sum += Math.hypot(state.x, state.z);
      n++;
    }
  }
  const avg = sum / n;
  assert.ok(avg > R, `średni promień ${avg} <= ${R} — ścina do środka zamiast wynosić`);
  assert.ok(avg < R * 1.5, `średni promień ${avg} — wynosi za mocno`);
});

test('duży krok czasu nie eksploduje (substepping)', () => {
  const state = primed(at(0, 1.5, 0));
  const target = at(1, 1.5, 1);
  for (let i = 0; i < 40; i++) inertiaStep(state, target, 0.25, 1);
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.vx));
  assert.ok(Math.abs(state.x - target.x) < 0.01);
});

test('skok celu ponad SNAP_DISTANCE to teleport z wyzerowaną prędkością', () => {
  const state = primed(at(0, 1.5, 0));
  inertiaStep(state, at(0.4, 1.5, 0), 1 / 60, 1);
  assert.ok(state.vx !== 0);
  const far = at(0.4 + SNAP_DISTANCE + 0.1, 1.5, 0);
  inertiaStep(state, far, 1 / 60, 1);
  assert.equal(state.x, far.x);
  assert.equal(state.vx, 0);
});

test('snapInertia primuje stan na celu z zerową prędkością', () => {
  const state = snapInertia({}, at(2, 3, 4));
  assert.deepEqual(
    { x: state.x, y: state.y, z: state.z, vx: state.vx, vy: state.vy, vz: state.vz },
    { x: 2, y: 3, z: 4, vx: 0, vy: 0, vz: 0 },
  );
  assert.equal(state.primed, true);
});

test('siła 0 w inertiaStep = przepisanie celu (bajpas w ruchu)', () => {
  const state = primed(at(0, 1.5, 0));
  inertiaStep(state, at(0.3, 1.6, -0.2), 1 / 60, 0);
  assert.deepEqual([state.x, state.y, state.z], [0.3, 1.6, -0.2]);
  assert.deepEqual([state.vx, state.vy, state.vz], [0, 0, 0]);
});

test('opóźnienie sprężyny na szybkim łuku NIE jest mylone ze scrubem', () => {
  // Regresja: strażnik snapu mierzył odległość podążacza od celu, więc przy
  // carvingu 4 s i pełnym suwaku pstrykał kilkadziesiąt razy na okrążenie
  // i kasował wyniesienie. Liczy się skok CELU między klatkami.
  // (Gołe koło jest łagodniejsze od toru ze splajnem, stąd okres 3 s —
  // przy 4 s lag wypada 0.55 m i test przestałby dotykać progu.)
  const R = 1.09;
  const omega = (Math.PI * 2) / 3; // okres 3 s — tu lag pewnie przekracza próg
  const state = primed(at(R, 1.5, 0));
  let maxGap = 0;
  for (let i = 0; i < 900; i++) {
    const t = i / 60;
    inertiaStep(state, at(R * Math.cos(omega * t), 1.5, R * Math.sin(omega * t)), 1 / 60, 1);
    if (t > 8) maxGap = Math.max(maxGap, Math.hypot(state.x - R * Math.cos(omega * t), state.z - R * Math.sin(omega * t)));
  }
  assert.ok(maxGap > SNAP_DISTANCE, `lag ${maxGap} — test nie dotyka progu, nic nie pilnuje`);
  assert.ok(Math.hypot(state.x, state.z) > R, 'snap zjadł wyniesienie — podążacz siedzi na torze');
});
