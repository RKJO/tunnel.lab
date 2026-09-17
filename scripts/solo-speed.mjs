/*
 * Solo Speed — sekwencja szybkościowa złożona wg odniesień zawodniczych FAI,
 * tych samych, które rysuje scena (COMPETITION w dimensions.js):
 *
 *  1. SNAKE: figura jest zdefiniowana PRZECIĘCIAMI linii — sześć razy Sideline,
 *     trzy razy Centreline (reguły 2.5-2.7, tak samo opisuje ją README sceny).
 *     Tor to krzywa Lissajous 2:1 w osiach obu płaszczyzn: cos(6πx) wzdłuż
 *     Centreline daje dokładnie 6 zmian znaku (przecięć płaszczyzny Sideline),
 *     cos(3πx) wzdłuż Sideline — dokładnie 3. Liczby są MIERZONE na
 *     wygenerowanych waypointach, nie deklarowane: zła liczba przecięć ubija
 *     generator, zanim cokolwiek trafi do pliku.
 *  2. VERTICAL: dwie orbity pionowe. Idzie przez `verticalOrbit` — ten sam
 *     generator co Eagle w panelu (Annex B, D-2): płaszczyzna wzdłuż
 *     Centreline, środek na wysokości Ringu, zacisk komory wmierzony.
 *
 * Leci w head-down (tak lata się speed), kurs wzdłuż toru. Wynik zapisuje się
 * do solo-speed.json; do bazy wchodzi przez `manage.py import_clips`.
 */
import { writeFileSync } from 'node:fs';
import { POSES } from '../src/poses/index.js';
import {
  defineClip,
  clipToJSON,
  clampToChamber,
  flightLimit,
  frontDeg,
} from '../src/anim/clip.js';
import { alongPath } from '../src/anim/orientation.js';
import { verticalOrbit } from '../src/anim/patterns.js';
import { COMPETITION, FLIGHT_ALTITUDE } from '../src/scene/dimensions.js';

const pose = POSES.find((p) => p.id === 'head-down-neutral');
const limit = flightLimit(pose);

/* --- Snake ------------------------------------------------------------- */

// Osie obu płaszczyzn sędziowskich, wprost z danych sceny.
const cl = COMPETITION.centrelineAngle;
const sl = COMPETITION.startSidelineAngle;
const u = { x: Math.cos(cl), z: Math.sin(cl) }; // wzdłuż płaszczyzny Centreline
const v = { x: Math.cos(sl), z: Math.sin(sl) }; // wzdłuż płaszczyzny Sideline

// Skrajny punkt (|A|,|B|) wypada w rogu obu amplitud, więc R dzieli się po
// przekątnej. 0,95 zostawia zapas na wybrzuszenie krzywej między waypointami.
const REACH = limit.radius * 0.95;
const A = REACH / Math.SQRT2;
const B = REACH / Math.SQRT2;

const SNAKE_KEYS = 25; // 24 przęsła — gęsto, bo figura tnie linie pod kątem
const SNAKE_PERIOD = 8;

const snakeWaypoints = Array.from({ length: SNAKE_KEYS }, (_, i) => {
  const x = i / (SNAKE_KEYS - 1);
  const a = A * Math.cos(6 * Math.PI * x); // składowa wzdłuż Centreline
  const b = B * Math.cos(3 * Math.PI * x); // składowa wzdłuż Sideline
  return {
    t: x * SNAKE_PERIOD,
    at: clampToChamber(
      { x: a * u.x + b * v.x, y: FLIGHT_ALTITUDE, z: a * u.z + b * v.z },
      limit,
    ),
  };
});

// Pomiar zamiast deklaracji: przecięcie płaszczyzny to zmiana znaku składowej
// wzdłuż osi DRUGIEJ płaszczyzny.
const signChanges = (waypoints, axis) => {
  let count = 0;
  let last = 0;
  for (const { at } of waypoints) {
    const s = Math.sign(at.x * axis.x + at.z * axis.z);
    if (s !== 0 && last !== 0 && s !== last) count += 1;
    if (s !== 0) last = s;
  }
  return count;
};

const sidelineCrossings = signChanges(snakeWaypoints, u);
const centrelineCrossings = signChanges(snakeWaypoints, v);
if (sidelineCrossings !== 6 || centrelineCrossings !== 3) {
  console.error(
    `Snake nie spełnia reguł: Sideline ${sidelineCrossings}/6, Centreline ${centrelineCrossings}/3`,
  );
  process.exit(1);
}

/* --- Vertical: dwie orbity --------------------------------------------- */

const ORBIT_PERIOD = 4;
const orbit = verticalOrbit({
  period: ORBIT_PERIOD,
  centreHeight: COMPETITION.ring.height,
  limit,
  pose,
});

// Orbita jest klipem zamkniętym; w otwartej sekwencji dwa okrążenia to dwa
// cykle waypointów plus powrót do punktu wejścia, żeby druga pętla się domknęła.
const GAP = 1; // przęsło dolotu ze Snake'a na orbitę
const orbitStart = SNAKE_PERIOD + GAP;
const orbitWaypoints = [0, 1].flatMap((cycle) =>
  orbit.waypoints.map((k) => ({
    ...k,
    at: { ...k.at },
    t: orbitStart + cycle * ORBIT_PERIOD + k.t,
  })),
);
orbitWaypoints.push({
  ...orbit.waypoints[0],
  at: { ...orbit.waypoints[0].at },
  t: orbitStart + 2 * ORBIT_PERIOD,
});

/* --- Sklejenie i zapis --------------------------------------------------- */

let clip = defineClip({
  id: 'solo-speed',
  label: 'Solo Speed',
  closed: false,
  waypoints: [
    { ...snakeWaypoints[0], poseId: pose.id },
    ...snakeWaypoints.slice(1),
    ...orbitWaypoints,
  ],
});

// Kurs Snake'a wzdłuż toru; orbita niesie swój kurs w pierwszym waypoincie
// (dziedziczony dalej), dokładnie jak przy wstawieniu Eagle'a z panelu.
clip = alongPath(clip, { to: SNAKE_KEYS - 1, frontOf: () => frontDeg(pose) });

const out = new URL('../solo-speed.json', import.meta.url);
writeFileSync(out, `${JSON.stringify([clipToJSON(clip)], null, 2)}\n`);
console.log(
  `Solo Speed: ${clip.waypoints.length} waypointów, Sideline ${sidelineCrossings}/6, ` +
    `Centreline ${centrelineCrossings}/3, orbity 2 -> solo-speed.json`,
);
