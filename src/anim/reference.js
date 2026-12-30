import * as THREE from 'three';
import { CHAMBER, COMPETITION } from '../scene/dimensions.js';
import { makeRigBuffer, poseRig } from '../scene/rig.js';
import { TUNABLE, applyOverrides, readAngle, setAngle } from '../poses/tunable.js';
import { deg } from '../poses/schema.js';
import { clipDuration, defineClip, poseIdAt, positionAt, sampleClip } from './clip.js';
import { wrap } from './orientation.js';
import { smoothWaypoints } from './section.js';

/**
 * Wzorcowa linia Snake'a: droga z rysunku w przepisach (FAI Solo Speed 2026, Annex A1) na całą szerokość komory,
 * a na niej ciało z poleconego Toru — te same Pozycje, pochylenia i obroty, chwila po chwili.
 *
 * Z góry wszystkie osiem Snake'ów to jedna droga (lustro jest zabronione): Start Sideline, przez środek na drugą
 * stronę, długi łuk po stronie drzwi i jeszcze raz przez środek. Sześć przecięć Sideline, trzy Centreline.
 *
 * Droga to łuki przy szybie, ciaśniejsze skręty i dwa proste przejścia przez środek. Układ: `th` = kąt od Start
 * Sideline w stronę drzwi, punkt komory liczy `onPlan`. Wszystkie długości w metrach, liczone po biodrach.
 */

const { startSidelineAngle: LINE, centrelineAngle: JUDGE } = COMPETITION;
/** Składowa wzdłuż Sideline (+ do Start Sideline) i w poprzek (+ na stronę drzwi) → punkt komory. */
const onPlan = (along, door) => ({
  x: along * Math.cos(LINE) - door * Math.cos(JUDGE),
  z: along * Math.sin(LINE) - door * Math.sin(JUDGE),
});
/** Punkt komory → `[wzdłuż Sideline, na stronę drzwi]`. */
export const toPlan = ({ x, z }) => [x * Math.cos(LINE) + z * Math.sin(LINE), -(x * Math.cos(JUDGE) + z * Math.sin(JUDGE))];
const polar = (r, th) => [r * Math.cos(th), r * Math.sin(th)];

/** Kąt przejścia przez środek od Sideline. Na rysunku FAI ok. 41°, w ośmiu lotach z 23.12.2026 mediana 72°. */
export const PASS = 60;
/** Promień skrętu od szyby do środka i z powrotem. */
export const TURN = 0.5;
/** Droga przed pierwszą linią i za ostatnią: tyle trzeba, żeby całe ciało było po właściwej stronie. */
const roomOf = (radius) => Math.max(0.9, radius * 0.85);

/**
 * Linia o promieniu `radius`: `{ length, marks, turns, at(s) }`. `turns` = `[od, do]` czterech rogów (skrętów). `marks` to droga do kolejnych miejsc figury: Start Sideline,
 * środek, druga Sideline, Centreline po stronie drzwi, Start Sideline, środek, druga Sideline.
 */
export function snakeLine(radius, { pass = PASS, turn = TURN } = {}) {
  const room = roomOf(radius);
  // Skręt nie może być ciaśniejszy ani szerszy, niż pozwala zwężona linia: proporcja zostaje.
  const rho = Math.min(turn, radius * 0.4);
  const out = radius - rho;
  const lean = Math.asin(rho / out); // o tyle wcześniej niż promień przejścia zaczyna się skręt
  const phi = deg(pass);
  const glass = phi - lean;
  const straight = out * Math.cos(lean);
  const bend = Math.PI / 2 + lean;
  const lobe = radius * glass + rho * bend + straight;
  const quarter = (radius * Math.PI) / 2;
  const marks = [room];
  for (const step of [lobe, lobe, quarter, quarter, lobe, lobe]) marks.push(marks.at(-1) + step);

  /**
   * Pół pętli od linii do środka: `s` od Sideline, `side` = która Sideline (0 albo π), `way` = 1, gdy kąt rośnie.
   * Druga połowa pętli to ta sama droga od tyłu.
   */
  const half = (s, side, way) => {
    if (s <= radius * glass) return polar(radius, side + (way * s) / radius);
    const [cx, cy] = polar(out, side + way * glass);
    const past = s - radius * glass;
    if (past <= rho * bend) {
      const [x, y] = polar(rho, side + way * (glass + past / rho));
      return [cx + x, cy + y];
    }
    return polar(Math.max(0, straight - (past - rho * bend)), side + way * phi);
  };
  const place = (s) => {
    const [start, mid1, far, , back, mid2, end] = marks;
    if (s < start) return polar(radius, (s - start) / radius);
    if (s < mid1) return half(s - start, 0, 1);
    if (s < far) return half(far - s, Math.PI, 1);
    if (s < back) return polar(radius, Math.PI - (s - far) / radius);
    if (s < mid2) return half(s - back, 0, -1);
    if (s < end) return half(end - s, Math.PI, -1);
    return polar(radius, Math.PI + (s - end) / radius);
  };
  const [from, to] = [radius * glass, radius * glass + rho * bend];
  const turns = [[marks[0] + from, marks[0] + to], [marks[2] - to, marks[2] - from], [marks[4] + from, marks[4] + to], [marks[6] - to, marks[6] - from]];
  return { length: marks.at(-1) + room, marks, turns, at: (s) => onPlan(...place(s)) };
}

const STEP = 0.02; // sekundy: gęstość, z jaką czyta się lot
const WIDE = 0.7; // metry od osi: tu kierunek na oś coś znaczy, bliżej środka liczy się przejście
const EASY = 1; // m/s: tyle liczy się jak lot, gdy flyer stoi albo kręci się w miejscu
const FLESH = 0.08; // metry ciała poza stawem, z zapasem do szyby
const TRUNK = 0.18; // to samo dla tułowia: za kręgosłupem i biodrami są jeszcze plecy
const LEAST = 8; // waypointów: z mniejszej liczby Snake'a nie ma
const CALM = 0.6; // sekundy: krótsze drgania ciała to odczyt z filmu, nie ruch flyera

const rowAt = (t, at) => {
  const [along, door] = toPlan(at);
  return { t, at, along, door, radius: Math.hypot(at.x, at.z) };
};
const times = (clip) => Array.from({ length: Math.round(clipDuration(clip) / STEP) + 1 }, (_, k) => clip.waypoints[0].t + Math.min(clipDuration(clip), k * STEP));

/**
 * Wiersze, w których lot przechodzi przez miejsca z `snakeLine().marks`, albo `null`, gdy to nie Snake z przepisów
 * (także jego lustro). `rows`: `along`, `door` i `radius` bioder, co `STEP`.
 */
function marksOf(rows) {
  const flips = (key) => rows.flatMap((r, k) => (k && Math.sign(rows[k - 1][key]) !== Math.sign(r[key]) ? [k] : []));
  // Szkic wycięty z filmu bywa ucięty o włos: zaczyna się tuż za pierwszą linią albo kończy tuż przed ostatnią.
  const crossed = [0, ...flips('door'), rows.length - 1];
  const sides = [1, 0, -1, 1, 0, -1]; // przy której Sideline leży przecięcie; 0 = w środku komory
  let best = null;
  for (let k = 0; k + sides.length <= crossed.length; k += 1) {
    const six = crossed.slice(k, k + sides.length);
    // Pierwsze przecięcie prowadzi na stronę drzwi; w drugą stronę to lustro, którego przepisy zabraniają.
    if (rows[Math.min(rows.length - 1, six[0] + 5)].door < 0) continue;
    const off = six.reduce((sum, i, n) => sum + Math.max(0, sides[n] ? 0.45 - sides[n] * rows[i].along : Math.abs(rows[i].along) - 0.6), 0);
    if (!best || off < best.off) best = { off, six };
  }
  if (!best || best.off > 0.35) return null;
  const [s1, s2, s3, s4, s5, s6] = best.six;
  // Przejście przez środek to miejsce najbliżej osi, ale blisko przecięcia: gdzie indziej w pętli też bywa się przy osi.
  const nearest = (a, m, b) => {
    let least = m;
    for (let i = Math.round((a + m) / 2); i <= (m + b) / 2; i += 1) if (rows[i].radius < rows[least].radius) least = i;
    return least;
  };
  const middle = flips('along').find((i) => i > s3 && i < s4 && rows[i].door > 0) ?? Math.round((s3 + s4) / 2);
  return [s1, nearest(s1, s2, s3), s3, middle, s4, nearest(s4, s5, s6), s6];
}

const wayOf = (rows) => rows.reduce((sum, r, k) => (k ? sum + Math.hypot(r.at.x - rows[k - 1].at.x, r.at.z - rows[k - 1].at.z) : 0), 0);

/** Snake w Torze: metry i sekundy od pierwszej linii do ostatniej, `null`, gdy Tor nie leci Snake'a z przepisów. */
export function snakeFlight(clip) {
  if (clip.waypoints.length < LEAST) return null;
  const rows = times(clip).map((t) => rowAt(t, positionAt(clip, t)));
  const marks = marksOf(rows);
  if (!marks) return null;
  const own = rows.slice(marks[0], marks[6] + 1);
  return { way: wayOf(own), seconds: own.at(-1).t - own[0].t };
}

const UP = new THREE.Vector3(0, 1, 0);
const about = (angle) => new THREE.Quaternion().setFromAxisAngle(UP, angle);
const bodyOf = ({ pitch, yaw, roll }) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(pitch), deg(yaw), deg(roll)));
const short = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const azimuth = ({ x, z }) => Math.atan2(x, z);
const tenth = (v) => Math.round(v * 10) / 10;
const mm = (v) => Math.round(v * 1000) / 1000;

/** Średnia ważona dzwonem o szerokości `sigma` (w wierszach); na końcach z tego, co jest. */
function bell(values, sigma) {
  const reach = Math.ceil(3 * sigma);
  return values.map((_, k) => {
    let [sum, all] = [0, 0];
    for (let i = Math.max(0, k - reach); i <= Math.min(values.length - 1, k + reach); i += 1) {
      const w = Math.exp(-0.5 * ((i - k) / sigma) ** 2);
      sum += w * values[i];
      all += w;
    }
    return sum / all;
  });
}

/** Lot chwila po chwili: miejsce bioder, obrót całego ciała, stawy względem bioder i waypoint, którego Pozycja obowiązuje. */
function flightOf(clip, poseOf) {
  const rig = makeRigBuffer();
  return times(clip).map((t) => {
    const { at, orientation, pose, waypoint, frac } = sampleClip(clip, t, null, { poseOf });
    poseRig(pose, rig, { applyBodyOrientation: false });
    const joints = Object.entries(rig.position)
      .filter(([name]) => name !== 'gaze' && name !== 'root')
      .map(([name, v]) => Object.assign(v.clone().applyQuaternion(orientation), { flesh: /^(pelvis|spine)/.test(name) ? TRUNK : FLESH }));
    return { ...rowAt(t, at), turn: orientation, pose, joints, from: frac > 0.5 ? Math.min(waypoint + 1, clip.waypoints.length - 1) : waypoint };
  });
}

/** Jak daleko od osi mogą być biodra, żeby całe ciało zostało w komorze; `away` = kąt od bioder na zewnątrz (`atan2(x, z)`). */
function widest(joints, away) {
  const [ox, oz] = [Math.sin(away), Math.cos(away)];
  return Math.min(...joints.map(({ x, z, flesh }) => {
    const aside = x * oz - z * ox;
    return Math.sqrt(Math.max(0, (CHAMBER.radius - flesh) ** 2 - aside * aside)) - (x * ox + z * oz);
  }));
}

/**
 * Snake odczytany z Toru, do `referenceSnake`: lot chwila po chwili i jego miejsca, albo `null`, gdy to nie Snake z przepisów.
 * `poseOf(clip, i)` jak w `sampleClip`, `baseOf(id)` = Pozycja z katalogu.
 *
 * Film bywa ucięty przed ostatnią linią, a flyer, który od razu leci dalej, przecina ją w środku komory zamiast przy szybie.
 * Trzeci carve Snake'a jest jak pierwszy, obrócony o pół tunelu, więc brakujący koniec bierze się stamtąd.
 */
export function readSnake(raw, { poseOf, baseOf }) {
  if (raw.waypoints.length < LEAST) return null;
  const clip = smoothWaypoints(raw, raw.waypoints.map((_, i) => i), CALM, { parts: ['turn', 'joints'], poseOf });
  const flown = flightOf(clip, poseOf);
  const marks = marksOf(flown);
  if (!marks) return null;
  const [start, , , , , , end] = marks;
  if (end < flown.length - 1 && flown[end].along < -0.45) return { raw, clip, flown, marks, baseOf };

  let cut = end;
  while (flown[cut].radius < WIDE) cut -= 1;
  const asWaypoint = (row, t, half, y = row.at.y) => {
    const { poseId } = poseIdAt(clip, row.from);
    const turn = half ? about(Math.PI).multiply(row.turn) : row.turn;
    const sign = half ? -1 : 1;
    return { t, at: { x: sign * row.at.x, y, z: sign * row.at.z }, poseId, ...waypointTurn(turn, baseOf(poseId), row.pose) };
  };
  const over = flown[cut].t;
  const whole = defineClip({
    ...clip,
    waypoints: [
      ...clip.waypoints.filter((w) => w.t < over - 0.1),
      asWaypoint(flown[cut], over, false),
      ...[0, 0.2, 0.4].map((s) => asWaypoint(flown[start + Math.round(s / STEP)], over + 0.4 + s, true, flown[cut].at.y)),
    ],
  });
  const poses = whole.waypoints.map((w) => applyOverrides(baseOf(w.poseId), w.tune ?? {}));
  const rows = flightOf(whole, (_, i) => poses[i]);
  const found = marksOf(rows);
  return found && { raw, clip: whole, flown: rows, marks: found, baseOf };
}

/**
 * Tor po wzorcowej linii z ciałem ze Snake'a (`readSnake`): `{ clip, radius, way, seconds, marks, turns }`; `marks` = sekundy, w których
 * wzorzec mija miejsca figury, `turns` = od której do której sekundy trwa każdy róg.
 *
 * `width`: 1 = najszerzej, jak wchodzi to ułożenie ciała; mniej = ta sama linia węziej. Średnia prędkość zostaje jak w locie,
 * więc krótsza droga to krótszy czas.
 */
export function referenceSnake({ raw, clip, flown, marks, baseOf }, { width = 1, step = 0.2 } = {}) {
  const figure = flown.slice(marks[0], marks[6] + 1);

  // Pojedyncze wyciągnięcie ręki czy nogi nie zwęża całej linii: tam biodra ustąpią same (niżej).
  const limits = figure.filter((r) => r.radius > WIDE).map((r) => widest(r.joints, azimuth(r.at))).sort((a, b) => a - b);
  const radius = limits[Math.floor(limits.length * 0.15)] * width;
  const line = snakeLine(radius);
  const way = line.marks[6] - line.marks[0];
  const speed = wayOf(figure) / (figure.at(-1).t - figure[0].t);
  const slower = way / wayOf(figure); // tyle razy dłużej trwa każda chwila lotu

  // Chwila lotu → miejsce na linii: między tymi samymi miejscami figury, tyle drogi, ile flyer jej wtedy zrobił (w piruecie
  // w środku trochę czasu zamiast drogi). Przed figurą i za nią leci się równo.
  const gone = [0];
  for (let k = 1; k < flown.length; k += 1) gone.push(gone[k - 1] + wayOf(flown.slice(k - 1, k + 1)) + EASY * STEP);
  const pace = speed * slower * STEP;
  const placeOf = (k) => {
    if (k <= marks[0]) return line.marks[0] - (marks[0] - k) * pace;
    if (k >= marks[6]) return line.marks[6] + (k - marks[6]) * pace;
    const n = marks.findIndex((m, i) => m <= k && k < marks[i + 1]);
    return line.marks[n] + ((gone[k] - gone[marks[n]]) / (gone[marks[n + 1]] - gone[marks[n]])) * (line.marks[n + 1] - line.marks[n]);
  };
  const [first, last] = [marks[0] - Math.floor(line.marks[0] / pace), marks[6] + Math.floor((line.length - line.marks[6]) / pace)];
  const index = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  // Każdy odcinek ma się inaczej do tego z filmu, więc prędkość przechodzi między nimi łagodnie.
  const ways = bell(index.map(placeOf), 6).map((s) => Math.min(line.length, Math.max(0, s)));
  const rows = index.map((k, i) => ({ own: flown[Math.min(flown.length - 1, Math.max(0, k))], at: line.at(ways[i]) }));

  // O ile obrócić ciało: tam, gdzie leci się szeroko, zwrot do osi zostaje ten sam, a przez środek różnica przechodzi równo.
  const turns = rows.map(({ own, at }) => (own.radius > WIDE && Math.hypot(at.x, at.z) > Math.min(WIDE, radius * 0.6) ? short(azimuth(at) - azimuth(own.at)) : null));
  const known = turns.flatMap((v, i) => (v === null ? [] : [i]));
  let spun = turns[known[0]];
  const shift = bell(rows.map((_, i) => {
    const next = known.find((j) => j >= i) ?? known.at(-1);
    const prev = known.findLast((j) => j <= i) ?? known[0];
    const share = next === prev ? 0 : (i - prev) / (next - prev);
    spun += short(turns[prev] + short(turns[next] - turns[prev]) * share - spun);
    return spun;
  }), 5);

  // Ręka albo noga, która sięga dalej niż linia: w tym miejscu biodra odsuwają się od szyby, łagodnie.
  const fits = rows.map(({ own, at }, i) => {
    const r = Math.hypot(at.x, at.z);
    // Ciało obrócone o `shift` w stronę `azimuth` to to samo, co nieobrócone w stronę odchyloną o tyle z powrotem.
    return r > 0.3 ? Math.min(1, widest(own.joints, azimuth(at) - shift[i]) / r) : 1;
  });
  const give = bell(fits.map((_, i) => Math.min(...fits.slice(Math.max(0, i - 15), i + 16))), 6).map((v, i) => Math.min(v, fits[i]));
  const heights = bell(rows.map(({ own }) => own.at.y), 15);

  const every = Math.round(step / STEP);
  const waypoints = rows.flatMap(({ own, at }, i) => {
    if (i % every !== 0 && i !== rows.length - 1) return [];
    const { poseId } = poseIdAt(clip, own.from);
    return [{
      t: mm(i * STEP * slower),
      at: { x: mm(at.x * give[i]), y: mm(heights[i]), z: mm(at.z * give[i]) },
      poseId,
      ...waypointTurn(about(shift[i]).multiply(own.turn), baseOf(poseId), own.pose),
    }];
  });
  // Pochodzenie bez filmu: wzorzec nie jest już lotem z nagrania i nie ma lecieć obok niego.
  const { code, labels } = raw.meta?.source ?? {};
  const source = { ...(code && { code }), ...(labels && { labels }), pattern: width };
  const made = defineClip({ ...raw, closed: false, waypoints, meta: { source } });
  const when = (s) => mm(ways.findIndex((w) => w >= s - 1e-6) * STEP * slower);
  return {
    clip: made,
    radius,
    turns: line.turns.map((turn) => turn.map(when)),
    // Zmierzone na Torze, tak samo jak lot, z którym się je porównuje; za wąska linia może już nie być Snake'iem.
    ...(snakeFlight(made) ?? { way, seconds: way / speed }),
    marks: line.marks.map(when),
  };
}

/** Części figury między przecięciami linii, w kolejności lotu: tak mówi o nich panel. */
const SIDELINE_PARTS = ['przed startem', 'róg 1', 'róg 2', 'łuk przy drzwiach', 'róg 3', 'róg 4', 'za ostatnią linią'];
const CENTRELINE_PARTS = ['przed środkiem', 'po pierwszym przejściu', 'łuk przy drzwiach', 'po drugim przejściu'];

/**
 * Ile całe ciało przechodzi za linię w każdej części Snake'a: `[{ line, part, t, room }]`, `room` w metrach, `t` = kiedy najwięcej.
 * Zero albo mniej to bust: jakaś część ciała została po drugiej stronie („entire body must completely cross each Sideline and
 * Centreline”).
 */
export function snakeRoom(clip, poseOf) {
  const rows = flightOf(clip, poseOf).map(({ t, at, along, door, joints }) => ({ t, along, door, reach: joints.map((v) => toPlan({ x: at.x + v.x, z: at.z + v.z })) }));
  const partsOf = (line, names, key, axis) => {
    const parts = [];
    for (const r of rows) {
      const side = Math.sign(r[key]) || 1;
      if (side !== parts.at(-1)?.side) parts.push({ side, room: -Infinity });
      const room = Math.min(...r.reach.map((p) => side * p[axis]));
      if (room > parts.at(-1).room) Object.assign(parts.at(-1), { room, t: r.t });
    }
    return parts.map(({ room, t }, n) => ({ line, part: names[n] ?? '', t, room }));
  };
  return [...partsOf('Sideline', SIDELINE_PARTS, 'door', 1), ...partsOf('Centreline', CENTRELINE_PARTS, 'along', 0)];
}

/** Najciaśniejsze miejsce figury (`snakeRoom`). Bez dolotu i wyjścia: ile ich zostaje, zależy od tego, gdzie ucięto Tor. */
export function tightest(clip, poseOf) {
  const ends = [SIDELINE_PARTS[0], SIDELINE_PARTS.at(-1)];
  return snakeRoom(clip, poseOf).filter((p) => !ends.includes(p.part)).reduce((a, b) => (b.room < a.room ? b : a));
}

/** Metry za linią, od których bust nie grozi: mniej to jeszcze nie bust, ale sędzia patrzy dwa razy. */
export const CLEAR = 0.1;
export const NARROWEST = 0.4;

/** Najwęższa linia (`width`), na której całe ciało przechodzi każdą linię z zapasem `CLEAR`. Od szerokiej w dół, do pierwszej za ciasnej. */
export function narrowest(snake, poseOf) {
  const clear = (percent) => tightest(referenceSnake(snake, { width: percent / 100 }).clip, poseOf).room >= CLEAR;
  let width = 100;
  for (const step of [5, 1]) while (width - step >= NARROWEST * 100 && clear(width - step)) width -= step;
  return width / 100;
}

/** Obrót i stawy jako pola waypointu: kurs, a w strojeniu kąty ciała i to, czym poza różni się od katalogu. */
function waypointTurn(turn, base, pose) {
  const body = bodyOf(base.body);
  const change = turn.clone().multiply(body.clone().invert());
  const heading = tenth(wrap(THREE.MathUtils.radToDeg(2 * Math.atan2(change.y, change.w))));
  const own = about(deg(-heading)).multiply(turn);
  let tune = {};
  for (const control of TUNABLE) {
    if (!control.group) continue;
    for (const side of control.sided ? ['left', 'right'] : [null]) {
      const value = readAngle(pose, control, side ?? 'left');
      if (Math.abs(value - readAngle(base, control, side ?? 'left')) >= 0.5) tune = setAngle(tune, control, side, tenth(value));
    }
  }
  if (own.angleTo(body) > deg(0.3)) {
    const { x, y, z } = new THREE.Euler().setFromQuaternion(own);
    const [pitch, yaw, roll] = [x, y, z].map((v) => tenth(THREE.MathUtils.radToDeg(v)));
    tune = { ...tune, body: { pitch, yaw, roll } };
  }
  return { heading, tune };
}
