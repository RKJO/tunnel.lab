/**
 * Kołysanie Skyvana na przelocie nad strefą, policzone, a nie narysowane: liniowy model lotu (podłużny i boczny) w lekkiej
 * turbulencji, z pilotem, który trzyma poziom, i z ubytkiem masy, gdy skoczek schodzi z bramy.
 *
 * Skąd liczby:
 * - masa własna 3331 kg, skrzydło 35,12 m², rozpiętość 19,79 m: dane typu (Wikipedia, „Short SC.7 Skyvan”, 2027-01-01);
 * - ramiona i powierzchnie ogona: z naszego modelu (`tools/blender-samolot/skyvan.py`);
 * - pochodne aerodynamiczne i momenty bezwładności: SZACUNEK z geometrii wzorami projektowymi (linia nośna, objętość
 *   ogona, promienie bezwładności jak u dwusilnikowych turbośmigłowych). Pomiarów z lotu Skyvana nie mamy;
 * - turbulencja: widmo Drydena (MIL-F-8785C, powyżej 600 m), sigma „lekka”.
 *
 * Znaki: pochylenie + = nos w górę, przechylenie + = prawe skrzydło w dół, odchylenie + = nos w prawo.
 */
const G = 9.81;
export const SKYVAN = {
  speed: 43, // m/s, ok. 155 km/h: przelot nad strefą
  rho: 0.819, // kg/m³ na 4000 m
  mass: 3331 + 90 + 400 + 4 * 95, // pusty + pilot + paliwo + czterech skoczków
  S: 35.12, b: 19.79, c: 1.78, // skrzydło: powierzchnia, rozpiętość, cięciwa
  cg: [2.6, 0.9], // środek ciężkości od krawędzi bramy: do przodu, w górę (ok. 30% cięciwy)
};
const JUMPER = { mass: 95, side: -0.4 }; // skoczek ze sprzętem stoi 0,4 m na lewo od osi
const GUST = { sigma: 0.9, length: 533 }; // m/s, m
// Pilot: stery na kąt, na prędkość kątową i powolne trymowanie (całka kąta), w 1/s², 1/s i 1/s³.
const PILOT = { pitch: [1.2, 0.8, 0.5], roll: [0.45, 0.6], yaw: 0.25 };

/** Pochodne w jednostkach SI: przyspieszenie na jednostkę prędkości albo prędkości kątowej. */
export function derivatives(p = SKYVAN) {
  const { speed: U, rho, mass: m, S, b, c } = p;
  const q = 0.5 * rho * U * U;
  const CL = (m * G) / (q * S); // ok. 1,6: lot z klapami, wolno i na dużym kącie natarcia
  const CD = 0.06 + (CL * CL) / (Math.PI * 11.15 * 0.8);
  // Ogon z modelu: statecznik 7,3 m² na ramieniu 6,35 m, dwa pióra steru razem 7 m² na 6,5 m.
  const VH = (7.3 * 6.35) / (S * c);
  const VV = (7 * 6.5) / (S * b);
  const [aw, at, av, wash] = [5, 4.2, 2.54, 0.34]; // siły nośne na radian i odchylenie strug
  const CLa = aw + (0.95 * at * 7.3 * (1 - wash)) / S;
  const Cma = aw * 0.05 + 0.5 - 0.95 * VH * at * (1 - wash); // skrzydło + pudełkowaty kadłub − statecznik
  const Cmq = (-2.2 * 0.95 * VH * at * 6.35) / c;
  const Ixx = m * ((b * 0.235) / 2) ** 2;
  const Iyy = m * ((12.21 * 0.34) / 2) ** 2;
  const Izz = m * (((b + 12.21) / 4) * 0.39) ** 2;
  const [L, N, M] = [(q * S * b) / Ixx, (q * S * b) / Izz, (q * S * c) / Iyy];
  return {
    Iyy, Ixx,
    Xu: (-2 * q * S * CD) / (m * U), Xw: (q * S * (CL - (2 * CL * aw) / (Math.PI * 11.15 * 0.8))) / (m * U),
    Zu: (-2 * G) / U, Zw: (-q * S * (CLa + CD)) / (m * U),
    Mw: (M * Cma) / U, Mq: (M * Cmq * c) / (2 * U), Mwd: (M * Cmq * wash * c) / (2 * U * U),
    Yv: (-q * S * 0.73) / (m * U),
    Lv: (-L * 0.09) / U, Lp: (-L * 0.53 * b) / (2 * U), Lr: (L * (CL / 4) * b) / (2 * U),
    Nv: (N * (0.95 * av * VV - 0.05)) / U, Np: (-N * (CL / 8) * b) / (2 * U), Nr: (-N * 0.165 * b) / (2 * U),
  };
}

/** Podmuch jako suma sinusów o amplitudach z widma Drydena; fazy z ziarna, więc każdy skok kołysze tak samo. */
function gusts(seed, density, n = 28) {
  let s = seed;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [from, to] = [0.12, 9]; // rad/s
  const waves = Array.from({ length: n }, (_, i) => {
    const edge = (k) => from * (to / from) ** (k / n);
    const w = edge(i + random());
    return [Math.sqrt(2 * density(w) * (edge(i + 1) - edge(i))), w, random() * 2 * Math.PI];
  });
  return (t) => waves.reduce((sum, [a, w, phase]) => sum + a * Math.sin(w * t + phase), 0);
}
const side = (w) => {
  const x = (GUST.length * w) / SKYVAN.speed;
  return ((GUST.sigma ** 2 * GUST.length) / (Math.PI * SKYVAN.speed)) * ((1 + 3 * x * x) / (1 + x * x) ** 2);
};
const rolling = (w) => {
  const { speed: U, b } = SKYVAN;
  return ((GUST.sigma ** 2 / (GUST.length * U)) * 0.8 * ((Math.PI * GUST.length) / (4 * b)) ** (1 / 3)) / (1 + ((4 * b * w) / (Math.PI * U)) ** 2);
};

export const RIDE_STEP = 0.02;
const SETTLE = 12; // s lotu przed ujęciem, żeby zaczynało się w środku ruchu
const CHASE = 1.3; // s: kamera leci obok, więc widać tylko szybkie ruchy, nie powolny dryf

/**
 * Tablice od 0 do `until` co `RIDE_STEP`: `pitch`, `roll`, `yaw` w radianach, `up`, `right` = ruch środka ciężkości w metrach
 * wobec lecącej obok kamery. `exit` = chwila, w której skoczek schodzi z bramy.
 */
export function rideTables(exit, until, { gust = 1, leaves = true, seed = 20270101 } = {}) {
  const d = derivatives();
  const { speed: U, mass, cg } = SKYVAN;
  const [wg, vg, pg] = [gusts(seed, side), gusts(seed + 77, side), gusts(seed + 991, rolling)];
  const gone = (t) => (leaves ? Math.min(1, Math.max(0, (t - exit + 0.1) / 0.2)) : 0); // ciężar schodzi z progu w 0,2 s
  // [u, w, q, θ, v, p, r, φ, ψ, prędkość w górę, w górę, prędkość w prawo, w prawo, całka θ]
  const rate = (t, [u, w, q, th, v, p, r, ph, psi, vu, up, vr, right, trim]) => {
    const lost = gone(t);
    const [wa, va, pa] = [w - gust * wg(t), v - gust * vg(t), p - gust * pg(t)];
    const lift = (lost * JUMPER.mass * G) / mass; // lżejszy samolot idzie w górę...
    const wd = d.Zu * u + d.Zw * wa + U * q - lift;
    const qd = d.Mw * wa + d.Mq * q + d.Mwd * (wd - U * q) - (lost * JUMPER.mass * G * cg[0]) / d.Iyy // ...i pochyla nos, bo ubyło mu ogona
      - PILOT.pitch[0] * th - PILOT.pitch[1] * q - PILOT.pitch[2] * trim;
    const vd = d.Yv * va - U * r + G * ph;
    const pd = d.Lv * va + d.Lp * pa + d.Lr * r - (lost * JUMPER.mass * G * JUMPER.side) / d.Ixx - PILOT.roll[0] * ph - PILOT.roll[1] * p;
    const rd = d.Nv * va + d.Np * pa + d.Nr * r - PILOT.yaw * psi;
    const [climb, drift] = [U * q - wd, vd + U * r];
    return [d.Xu * u + d.Xw * wa - G * th, wd, qd, q, vd, pd, rd, p, r,
      climb - vu / CHASE, vu - up / CHASE, drift - vr / CHASE, vr - right / CHASE, th];
  };
  const add = (a, b, k) => a.map((x, i) => x + b[i] * k);
  let x = new Array(14).fill(0);
  const out = { pitch: [], roll: [], yaw: [], up: [], right: [] };
  const h = RIDE_STEP;
  for (let i = -Math.round(SETTLE / h); i <= Math.ceil(until / h) + 1; i++) {
    const t = i * h;
    if (i >= 0) {
      for (const [k, j] of [['pitch', 3], ['roll', 7], ['yaw', 8], ['up', 10], ['right', 12]]) out[k].push(x[j]);
    }
    const a = rate(t, x);
    const b = rate(t + h / 2, add(x, a, h / 2));
    const c = rate(t + h / 2, add(x, b, h / 2));
    const e = rate(t + h, add(x, c, h));
    x = x.map((v, k) => v + (h / 6) * (a[k] + 2 * b[k] + 2 * c[k] + e[k]));
  }
  return out;
}
