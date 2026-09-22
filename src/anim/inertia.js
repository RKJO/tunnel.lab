/**
 * Bezwładność lotu — sprężynowo-tłumiony podążacz pozycji z toru.
 *
 * Dlaczego układ DRUGIEGO rzędu: chodzi o pęd. Właściciel chce, żeby flyera
 * na zakręcie lekko WYNOSIŁO na zewnątrz łuku — a filtr pierwszego rzędu
 * (low-pass pozycji) nie ma prędkości, więc zawsze goni cel po cięciwie
 * i ścina zakręty DO ŚRODKA. Sprężyna z tłumieniem niesie prędkość dalej
 * i na łuku przestrzeliwuje na zewnątrz, jak masa na gumce.
 *
 * Tłumienie ζ<1 przy pełnym suwaku jest celowe: przestrzelenie skoku to
 * ~13% korekty (exp(−πζ/√(1−ζ²))) — widać „wyniesienie", ale nic nie buja
 * się w nieskończoność. Suwak 0 = bajpas, bit w bit dzisiejsze zachowanie.
 *
 * Semi-implicit Euler z podkrokiem 1/120 s: stabilny przy ω·h ≪ 1 i tani.
 * `dt` przycięte do 0.25 s — po zwisie karty przeglądarki nie ma sensu
 * całować kilkusekundowego skoku, i tak wejdzie snap.
 */

/** Skok celu powyżej tego dystansu (m) to scrub/teleport, nie lot — snap. */
export const SNAP_DISTANCE = 0.6;

const SUBSTEP = 1 / 120;
const MAX_DT = 0.25;

/**
 * Mapowanie suwaka s∈(0,1] na sprężynę; null = bajpas.
 * s=1 → ω=5 rad/s, ζ=0.55 — wyraźne wyniesienie; s→0 → ω=14, ζ=1
 * (sztywno i krytycznie, tuż przed bajpasem nie ma już czym bujać).
 */
export function springParams(strength) {
  if (strength <= 0) return null;
  const s = Math.min(strength, 1);
  return { omega: 14 - 9 * s, zeta: 1.0 - 0.45 * s };
}

/** Primuje stan na celu z zerową prędkością (teleport). */
export function snapInertia(state, target) {
  state.x = target.x;
  state.y = target.y;
  state.z = target.z;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.primed = true;
  return state;
}

/** Jeden krok podążania; mutuje i zwraca `state`. */
export function inertiaStep(state, target, dt, strength) {
  const p = springParams(strength);
  if (!p || !state.primed) return snapInertia(state, target);

  const dx = target.x - state.x;
  const dy = target.y - state.y;
  const dz = target.z - state.z;
  // Kwadraty zamiast Math.hypot — to leci co klatkę dla każdego flyera.
  if (dx * dx + dy * dy + dz * dz > SNAP_DISTANCE * SNAP_DISTANCE) {
    return snapInertia(state, target);
  }

  const k = p.omega * p.omega;
  const c = 2 * p.zeta * p.omega;
  let remaining = Math.min(dt, MAX_DT);
  while (remaining > 0) {
    const h = remaining < SUBSTEP ? remaining : SUBSTEP;
    remaining -= h;
    state.vx += (k * (target.x - state.x) - c * state.vx) * h;
    state.vy += (k * (target.y - state.y) - c * state.vy) * h;
    state.vz += (k * (target.z - state.z) - c * state.vz) * h;
    state.x += state.vx * h;
    state.y += state.vy * h;
    state.z += state.vz * h;
  }
  return state;
}
