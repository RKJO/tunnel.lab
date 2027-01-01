import * as THREE from 'three';
import { blendPoses, definePose, resolvePose } from '../poses/schema.js';
import { RIDE_STEP, SKYVAN, rideTables } from './samolotRuch.js';

/**
 * Wejście w Niebo z samolotu (model: `tools/blender-samolot/README.md`): czysta matematyka ujęcia, bez Reacta.
 *
 * Skydiver stoi przy zerze sceny, tam gdzie zaczyna się Tor, a samolot, świat i kamera ruszają się względem
 * niego. Wszystko jest funkcją czasu ujęcia `T`, bez sumowania klatek: pauza stoi, a ten sam `T` daje ten sam obraz.
 */
export const EXIT = 5.6; // palce schodzą z krawędzi
export const END = 11.6; // kamera i flyer są dokładnie tam, gdzie zaczyna się zwykły widok
const FLIGHT = END - EXIT;
/** Kurs samolotu w układzie studia: x = cos, z = sin. Światło na poszyciu jest wypalone dla tego kursu (`wypal.py`). */
export const HEADING = -100;
const rad = THREE.MathUtils.degToRad;
const F = [Math.cos(rad(HEADING)), Math.sin(rad(HEADING))]; // przód samolotu (x, z)
const P = [-F[1], F[0]]; // prawa burta
/** Ten sam kurs w konwencji `sampleClip` (0 = przodem do +Z): Skydiver stoi w bramie przodem do lotu. */
const STAND = THREE.MathUtils.radToDeg(Math.atan2(F[0], F[1]));
const JUMP_RUN = SKYVAN.speed;
const HOP = 1.2; // odskok w tył, m/s

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
const smoother = (v) => { const u = clamp01(v); return u * u * u * (u * (6 * u - 15) + 10); };
const mix = (a, b, t) => a + (b - a) * t;
const at = (table, tau, step = STEP) => {
  const x = Math.min(table.length - 1, Math.max(0, tau / step));
  const k = Math.min(Math.floor(x), table.length - 2);
  return mix(table[k], table[k + 1], x - k);
};

const STEP = 0.01;
/**
 * Droga po wyjściu z oporem kwadratowym: `k = g / v∞²`, wiatr względny przeciw prędkości. `fwd`, `up` = ucieczka samolotu
 * wobec skoczka; `gamma` = kąt wiatru (0 poziomo, 90 pionowo). `drop`, `run` = ruch świata pod spodem: od 2,5 s
 * dociągany do prędkości, z którą zaczyna Tor (`endSpeed`), inaczej na styku byłoby szarpnięcie.
 */
export function exitTables(endSpeed, terminal = 200 / 3.6) {
  const k = 9.81 / terminal ** 2;
  let [vx, vy, x, y, wx, wy] = [JUMP_RUN - HOP, 0, 0, 0, 0, 0];
  const t = { fwd: [0], up: [0], gamma: [0], drop: [0], run: [0], ride: rideTables(EXIT, END) };
  for (let i = 1; i <= FLIGHT / STEP; i++) {
    const v = Math.hypot(vx, vy);
    vx -= k * v * vx * STEP;
    vy += (9.81 - k * v * vy) * STEP;
    x += vx * STEP;
    y += vy * STEP;
    const tau = i * STEP;
    const w = smooth((tau - 2.5) / (FLIGHT - 2.5));
    wx += mix(vx, 0, w) * STEP;
    wy += mix(vy, endSpeed, w) * STEP;
    t.fwd.push(JUMP_RUN * tau - x);
    t.up.push(y);
    t.gamma.push(THREE.MathUtils.radToDeg(Math.atan2(vy, vx)));
    t.drop.push(wy);
    t.run.push(wx);
  }
  return t;
}

/** Gdzie jest świat pod spodem: ile metrów nad startem Toru i ile za osią zrzutu (w kierunku lotu). */
export function worldAt(T, t) {
  const tau = Math.max(0, T - EXIT);
  const n = t.drop.length - 1;
  const back = t.run[n] - at(t.run, tau) + JUMP_RUN * Math.max(0, EXIT - T);
  return { above: t.drop[n] - at(t.drop, tau), x: -back * F[0], z: -back * F[1] };
}

/**
 * Gdzie w chwili `T` jest powietrze (stoi względem ziemi) wobec Skydivera: `f` = metry w kierunku lotu, `u` = w górę, `x y z` to samo w układzie
 * studia, `fx fz` i `px pz` = kierunek lotu i prawa burta. Najpierw płynie do tyłu, a po wyjściu coraz bardziej w górę.
 */
export function airDrift(T, t, out) {
  const w = worldAt(T, t);
  const f = -(w.x * F[0] + w.z * F[1]);
  return Object.assign(out, { f, u: -w.above, x: f * F[0], y: -w.above, z: f * F[1], fx: F[0], fz: F[1], px: P[0], pz: P[1] });
}

const _euler = new THREE.Euler();
const _tilt = new THREE.Quaternion();
const _arm = new THREE.Vector3();
const _rest = new THREE.Quaternion();
/**
 * Kołysanie z modelu lotu (`samolotRuch.js`): kąty samolotu i przesunięcie jego punktu `p` (układ samolotu: dziób, góra, prawo,
 * od krawędzi bramy). Samolot obraca się wokół środka ciężkości, więc brama, 2,6 m za nim, chodzi w górę i w dół najmocniej.
 */
function rideAt(T, ride, p) {
  const [roll, pitch, yaw, up, right] = [ride.roll, ride.pitch, ride.yaw, ride.up, ride.right].map((k) => at(k, T, RIDE_STEP));
  _tilt.setFromEuler(_euler.set(roll, -yaw, pitch, 'YZX'));
  const [x, y, z] = [p[0] - SKYVAN.cg[0], p[1] - SKYVAN.cg[1], p[2]];
  _arm.set(x, y, z).applyQuaternion(_tilt);
  return { roll, pitch, yaw, move: [_arm.x - x, _arm.y - y + up, _arm.z - z + right] };
}
const SILL = [0, 0, 0];
const FEET = [-0.16, 0, -0.4]; // tu stoi Skydiver

/** Biodra wobec miejsca, w którym zaczyna się Tor: [przód, góra, prawo]. */
function hipsAt(T) {
  if (T < EXIT) {
    const dip = smooth((T - 4.55) / 0.4);
    const go = clamp01((T - 5.15) / (EXIT - 5.15)) ** 2;
    return [mix(-0.05 * dip, -0.2, go), mix(-0.1 * dip, 0.04, go), 0];
  }
  const back = 1 - smooth(T - EXIT);
  return [-0.2 * back, 0.04 * back, 0];
}

/** Samolot: położenie krawędzi podłogi w bramie (układ studia, względem startu Toru) i kąty w radianach (`samolotRuch.js`). */
export function planeAt(T, t, out) {
  const tau = Math.max(0, T - EXIT);
  // Skydiver stoi 0,40 m na lewo od osi kabiny: lewa dłoń sięga wręgi, a kamera z prawej ma na niego otwarty widok.
  let [f, u, r] = [0.16, -0.88, 0.4];
  if (tau > 0) {
    f += at(t.fwd, tau);
    u += at(t.up, tau);
  }
  const { roll, pitch, yaw, move } = rideAt(T, t.ride, SILL);
  f += move[0];
  u += move[1];
  r += move[2];
  out.position.set(f * F[0] + r * P[0], u, f * F[1] + r * P[1]);
  return Object.assign(out, { roll, pitch, yaw });
}

/* Pozy ujęcia (instruktor może je poprawić jak każdą inną). Kąty stawów jak w `src/poses/`. */
const STANCE = { spineLower: { arch: 0 }, spineMid: { arch: 2 }, spineUpper: { arch: 4 } };
const pose = (id, joints) => definePose({ id, name: id, orientation: 'belly', body: { pitch: 90, roll: 0, yaw: 0 }, joints, cues: [] });
const STANDING = pose('exit-stand', {
  ...STANCE,
  head: { pitch: 12 },
  clavicle: { lift: -4, forward: 0 },
  shoulder: { abduct: 26, forward: 10, twist: -31 },
  elbow: { bend: 25 },
  hip: { extend: -40, spread: 10, rotate: 10 },
  knee: { bend: 48 },
  ankle: { point: -18, roll: -10 },
  left: { clavicle: { lift: 2 }, shoulder: { abduct: 71, forward: 0, twist: 45 }, elbow: { bend: 75 } },
});
const READY = pose('exit-ready', {
  ...STANCE,
  head: { pitch: 22 },
  clavicle: { lift: -4, forward: 0 },
  shoulder: { abduct: 26, forward: -10, twist: -31 },
  elbow: { bend: 35 },
  hip: { extend: -62, spread: 10, rotate: 10 },
  knee: { bend: 72 },
  ankle: { point: -26, roll: -10 },
  left: { clavicle: { lift: 2 }, shoulder: { abduct: 71, forward: 0, twist: 75 }, elbow: { bend: 90 } },
});
const PUSH = pose('exit-push', {
  spineLower: { arch: 7 },
  spineMid: { arch: 6 },
  spineUpper: { arch: 5 },
  head: { pitch: 10 },
  clavicle: { lift: 4, forward: 0 },
  shoulder: { abduct: 45, forward: 30, twist: 10 },
  elbow: { bend: 55 },
  hip: { extend: -20, spread: 15, rotate: 8 },
  knee: { bend: 18 },
  ankle: { point: 10, roll: -8 },
  left: { shoulder: { abduct: 65, forward: 30, twist: 45 }, elbow: { bend: 75 } },
});
const HILL = pose('exit-hill', {
  spineLower: { arch: 12 },
  spineMid: { arch: 11 },
  spineUpper: { arch: 7 },
  head: { pitch: 40 },
  clavicle: { lift: 6, forward: 0 },
  shoulder: { abduct: 88, forward: 20, twist: 80 },
  elbow: { bend: 70 },
  hip: { extend: 10, spread: 24, rotate: 0 },
  knee: { bend: 24 },
  ankle: { point: 25 },
});

const HORIZON = { ...HILL, joints: { ...HILL.joints, head: { ...HILL.joints.head, pitch: 60 } } };
const arm = ({ joints }) => ({ shoulder: resolvePose({ joints }, 'left').shoulder, elbow: resolvePose({ joints }, 'left').elbow });

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const _q = new THREE.Quaternion();
const spin = (axis, deg) => _q.setFromAxisAngle(axis, rad(deg));

/** Brzuch zawsze do wiatru względnego: `gamma` 0 = stoi przodem do lotu, 90 = zwykłe leżenie na brzuchu o kursie `course`. */
export function bellyToWind(gamma, course, lean, out) {
  out.identity();
  return out
    .multiply(spin(UP, STAND))
    .multiply(spin(RIGHT, gamma - 90))
    .multiply(spin(UP, course - STAND))
    .multiply(spin(RIGHT, 90 + lean));
}

/** Od tej chwili ciało przechodzi w pierwszą Pozycję Toru: 2,8 s, żeby nawet obrót na plecy albo na głowę był spokojny. */
const LAND = 8.8;
/**
 * Rozbieg: Tor rusza od razu ze swoją prędkością, więc w ostatniej sekundzie Skydiver już ją nabiera i w `END` jest dokładnie
 * na starcie. Zwraca czas (ujemny, do −0,15 s), o który cofnąć się po torze z prędkością startową.
 */
const RUN_IN = 1.4;
const runIn = (T) => { const u = clamp01((T - END) / RUN_IN + 1); return RUN_IN * (u * u * u - u * u); };

/** Prawdziwy „hill” trwa ok. 10 s; od 2 s po wyjściu dociągamy go do poziomu, żeby Tor zaczął się w tym ujęciu. */
const windAngle = (tau, t) => mix(at(t.gamma, tau), 90, smoother((tau - 1.2) / 4.6));
const shortest = (a, b) => a + ((((b - a) % 360) + 540) % 360) - 180;
/** Obrót do kursu Toru: z dwóch dróg ta, na której widać twarz (kurs ku kamerze, azymut 55°), byle nie dłuższa niż 230°. */
const TOWARDS = 35;
function turnTo(from, to) {
  const near = shortest(from, to);
  const far = near + (near > from ? -360 : 360);
  const passes = (end) => {
    const face = from + ((((TOWARDS - from) % 360) + 360) % 360);
    return end > from ? face < end : face - 360 > end;
  };
  return !passes(near) && passes(far) && Math.abs(far - from) < 230 ? far : near;
}

/**
 * Skydiver w chwili `T`. `end` = próbka, od której zacznie Tor, `end.rate` = jej prędkości (`rateOf`); w `END` wynik jest nią samą, więc na styku nic nie skacze.
 */
export function flyerAt(T, t, end) {
  if (T >= END) return end;
  const tau = Math.max(0, T - EXIT);
  const orientation = new THREE.Quaternion();
  let body;
  let lean;
  if (T < 5.15) {
    const u = smooth((T - 4.55) / 0.4);
    body = blendPoses(STANDING, READY, u);
    lean = mix(10, 16, u);
  } else if (T < EXIT) {
    const u = ((T - 5.15) / (EXIT - 5.15)) ** 2;
    body = blendPoses(READY, PUSH, u);
    // Dłoń puszcza ramę dopiero pod koniec ugięcia, więc lewa ręka idzie osobno.
    const hand = blendPoses(READY, PUSH, clamp01((T - 5.35) / 0.25) ** 2);
    body = { ...body, joints: { ...body.joints, left: { ...body.joints.left, ...arm(hand) } } };
    lean = mix(16, -6, u);
  } else {
    const u = smoother(tau / 1.3);
    body = blendPoses(PUSH, HILL, u);
    lean = mix(-6, 0, u);
  }
  const course = mix(STAND, turnTo(STAND, end.heading), smoother((tau - 1.8) / 4.2));
  bellyToWind(tau > 0 ? windAngle(tau, t) : 0, course, lean, orientation);

  const look = smoother((T - 8) / 1.8); // wzrok wraca z samolotu na horyzont
  if (look > 0) body = blendPoses(body, HORIZON, look);

  const land = smoother((T - LAND) / (END - LAND));
  const early = runIn(T);
  const { move = [0, 0, 0], turn = [0, 0, 0] } = end.rate ?? {};
  if (land > 0) {
    // Obrót do pierwszej Pozycji liczony od ułożenia z końca skoku, jeden na całe przejście. `slerp` do celu z ruchomego
    // początku przy obrocie o pół koła (Pozycja na plecach) zmieniał stronę w jednej klatce.
    bellyToWind(90, turnTo(STAND, end.heading), 0, _rest).invert().multiply(end.orientation);
    orientation.multiply(_tilt.identity().slerp(_rest, land));
    _arm.set(...turn).multiplyScalar(early);
    const angle = _arm.length();
    if (angle > 1e-9) orientation.premultiply(_tilt.setFromAxisAngle(_arm.divideScalar(angle), angle));
    if (end.pose) body = blendPoses(body, end.pose, land);
  }
  const [f, u, r] = hipsAt(T);
  // W bramie jedzie razem z podłogą, po wyjściu zostaje z tym, co dostał od samolotu, i wraca na oś.
  const free = 1 - smoother(tau / 1.6);
  const ride = rideAt(Math.min(T, EXIT), t.ride, FEET).move.map((v) => v * free);
  return {
    ...end,
    at: {
      x: end.at.x + move[0] * early + (f + ride[0]) * F[0] + (r + ride[2]) * P[0],
      y: end.at.y + move[1] * early + u + ride[1],
      z: end.at.z + move[2] * early + (f + ride[0]) * F[1] + (r + ride[2]) * P[1],
    },
    orientation,
    pose: body,
  };
}

/** Prędkość Toru między dwiema próbkami odległymi o `dt`: przesunięcie w m/s i obrót w rad/s (oś × prędkość, układ studia). */
export function rateOf(a, b, dt) {
  const q = b.orientation.clone().multiply(a.orientation.clone().invert());
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const s = Math.hypot(q.x, q.y, q.z);
  const k = s > 1e-7 ? (2 * Math.atan2(s, q.w)) / s / dt : 0;
  return {
    move: [(b.at.x - a.at.x) / dt, (b.at.y - a.at.y) / dt, (b.at.z - a.at.z) / dt],
    turn: [q.x * k, q.y * k, q.z * k],
  };
}

/** Kamera: czas, azymut, odległość, wysokość, cel (w przód samolotu, w górę), pole widzenia, mnożnik odległości w pionowym kadrze. */
const SHOT = [
  [0, -50, 80, 5, 1.6, 0.9, 22, 1.15],
  [1.5, -42, 42, 2.2, 1.6, 0.8, 31, 1.4],
  [2.7, -10, 18.5, -0.6, 0.8, 0.5, 45, 1.7],
  [3.8, 34, 10, -1.3, -0.3, 0.2, 50, 1.35],
  [4.8, 62, 6.3, -1.25, 0, 0, 46, 1.2],
  [5.6, 65, 5.7, -1.4, 0.1, 0.25, 50, 1.2],
  [6.5, 66, 5.3, -2, 0.8, 1.4, 65, 1.2],
  [7.5, 62, 5.2, -2.1, 0.9, 1.7, 68, 1.15],
  [9, 54, 3.9, -1.1, 0.2, 0.5, 56, 1.1],
  [11.6, 50, 4.2, 0.1, 0, 0, 60, 1.1],
];

/** Monotoniczny Hermite (Fritsch–Carlson): zwykły Catmull-Rom przestrzela i wjechałby kamerą w ogon. */
function pchip(xs, ys) {
  const n = xs.length;
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = [d[0]];
  for (let i = 1; i < n - 1; i++) {
    const [a, b] = [2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]];
    m.push(d[i - 1] * d[i] <= 0 ? 0 : (a + b) / (a / d[i - 1] + b / d[i]));
  }
  m.push(0);
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const u = clamp01((x - xs[i]) / h[i]);
    const [u2, u3] = [u * u, u * u * u];
    return (
      ys[i] * (2 * u3 - 3 * u2 + 1) + h[i] * m[i] * (u3 - 2 * u2 + u) + ys[i + 1] * (3 * u2 - 2 * u3) + h[i] * m[i + 1] * (u3 - u2)
    );
  };
}
const times = SHOT.map((k) => k[0]);
const track = [1, 2, 3, 4, 5, 6, 7].map((c) => pchip(times, SHOT.map((k) => (c === 2 ? Math.log(k[c]) : k[c]))));

/**
 * Kamera w chwili `T`. `frame` = zwykły kadr, w którym ujęcie się kończy (`position`, `target` jako Vector3, `fov`),
 * `from` = biodra na starcie Toru. Od 7,8 s ścieżka przechodzi w ten kadr we współrzędnych walcowych.
 */
export function cameraAt(T, frame, from, aspect, out) {
  const [az0, r0, h0, cf0, cu0, fov0, tall] = track.map((f) => f(T));
  const w = smoother((T - 7.8) / (END - 7.8));
  const reach = Math.exp(r0) * mix(1, tall, clamp01((1.4 - aspect) / 0.6));
  const dx = frame.position.x - from.x;
  const dz = frame.position.z - from.z;
  const az = rad(mix(az0, shortest(az0, THREE.MathUtils.radToDeg(Math.atan2(dz, dx))), w));
  const r = mix(reach, Math.hypot(dx, dz), w);
  out.position.set(from.x + r * Math.cos(az), from.y + mix(h0, frame.position.y - from.y, w), from.z + r * Math.sin(az));
  out.target.set(from.x + cf0 * F[0], from.y + cu0, from.z + cf0 * F[1]).lerp(frame.target, w);
  out.fov = mix(fov0, frame.fov, w);

  // Trzęsienie tylko w strumieniu za śmigłami: przy samolocie drobne, jeden miękki podmuch przy wyjściu, a w spadaniu kamera
  // leci gładko (właściciel 2027-01-01: „to drżenie na powietrzu jest dziwne”).
  const tau = T - EXIT;
  const gust = 0.25 * smooth(tau / 0.2) * (1 - smooth((tau - 0.2) / 0.9));
  const amount = rad((0.03 + 0.14 * smooth((T - 2.5) / 1.5)) * (1 - smooth(tau / 0.7)) + gust);
  const reachNow = out.position.distanceTo(out.target) * amount;
  const side = 0.7 * Math.sin(T * 7.1) + 0.3 * Math.sin(T * 12.7 + 1);
  out.target.x += reachNow * side * P[0];
  out.target.z += reachNow * side * P[1];
  out.target.y += reachNow * (0.7 * Math.sin(T * 8.3 + 3) + 0.3 * Math.sin(T * 14.1));
  return out;
}

/*
 * Cień samolotu na Skydiverze bez cieni na żywo: pięć punktów ciała pyta kilka płyt, czy widać słońce.
 * Układ samolotu jak w GLB: X ku dziobowi od krawędzi podłogi, Y góra, Z prawa burta; słońce z `sky.json` dla `HEADING`.
 */
const SUN = [0.6824, 0.6157, 0.394];
const ROOFS = [ // poziome płyty: [y, x od, x do, |z| do]
  [0, 0, 7.55, 1.05],
  [2, -3.75, 5.75, 1.05],
  [2.45, 1.35, 3.13, 9.9],
  [1.6, -4.7, -3.4, 2.62],
];
const sillAt = (x) => (x >= 0 ? -0.16 : Math.max(0, (-x - 0.65) * 0.36));
export function sunAt(x, y, z) {
  for (const [h, from, to, half] of ROOFS) {
    const s = (h - y) / SUN[1];
    const px = x + SUN[0] * s;
    if (s > 1e-3 && px > from && px < to && Math.abs(z + SUN[2] * s) < half) return 0;
  }
  const s = (1.05 - z) / SUN[2];
  const [px, py] = [x + SUN[0] * s, y + SUN[1] * s];
  return s > 1e-3 && px > -3.4 && px < 7.25 && py > sillAt(px) && py < 2.2 ? 0 : 1;
}

/**
 * Światło na Skydiverze w chwili `T`: `sun` 0–1 (wchodzi 0,7–1,1 s po wyjściu, od stóp), `sky` 0–1 (ile nieba widzi),
 * `ground` = odbicie od ziemi i jasnej bramy; ujęcie patrzy na niego z dołu, a zwykłe Niebo tego światła nie ma, więc przed końcem gaśnie.
 */
export function shadeAt(T, t) {
  const tau = T - EXIT;
  const ground = mix(6, 9, smooth(tau / 0.8)) * (1 - smooth((T - 9.2) / (END - 9.4)));
  if (tau > 1.6) return { ground, sun: 1, sky: smooth((tau - 0.1) / 1.8) * 0.45 + 0.55 };
  const f = tau > 0 ? at(t.fwd, tau) : 0;
  const u = tau > 0 ? at(t.up, tau) : 0;
  let sun = 0;
  for (let k = 0; k < 9; k++) sun += sunAt(-0.16 - f, 0.1 + k * 0.2 - u, -0.4);
  return { ground, sun: sun / 9, sky: smooth((tau - 0.1) / 1.8) * 0.45 + 0.55 };
}
