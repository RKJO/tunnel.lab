import * as THREE from 'three';
import { COMPETITION } from '../scene/dimensions.js';
import { makeRigBuffer, poseRig } from '../scene/rig.js';
import { TUNABLE, applyOverrides, readAngle, setAngle } from '../poses/tunable.js';
import { deg } from '../poses/schema.js';
import { clipDuration, defineClip, poseIdAt, positionAt, sampleClip } from './clip.js';
import { wrap } from './orientation.js';
import { smoothWaypoints } from './section.js';

/**
 * Wzorcowa linia Snake'a: droga z rysunku w przepisach (FAI Solo Speed 2026, Annex A1), jedna dla wszystkich figur (`PATTERN`),
 * a na niej ciało z poleconego Toru — te same Pozycje, pochylenia i obroty, miejsce po miejscu.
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
/** Droga przed pierwszą linią i za ostatnią: tyle trzeba, żeby całe ciało było po właściwej stronie, ale nie dalej niż do Centreline. */
const roomOf = (radius) => Math.min(Math.max(0.9, radius * 0.85), radius * 1.4);

/**
 * Linia o promieniu `radius`: `{ radius, length, marks, turns, at(s) }`. `turns` = `[od, do]` czterech rogów (skrętów). `marks` to droga do kolejnych miejsc figury: Start Sideline,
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
  return { radius, length: marks.at(-1) + room, marks, turns, at: (s) => onPlan(...place(s)) };
}

const STEP = 0.02; // sekundy: gęstość, z jaką czyta się lot
const WIDE = 0.7; // metry od osi: tu kierunek na oś coś znaczy, bliżej środka liczy się przejście
const EASY = 1; // m/s: tyle liczy się jak lot, gdy flyer stoi albo kręci się w miejscu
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
      .map(([, v]) => v.clone().applyQuaternion(orientation));
    return { ...rowAt(t, at), turn: orientation, pose, joints, from: frac > 0.5 ? Math.min(waypoint + 1, clip.waypoints.length - 1) : waypoint };
  });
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
 * Jeden wzorzec dla wszystkich ośmiu Snake'ów (właściciel, 30.12.2026): ta sama linia, wysokość i czas. Z góry figury są jedną drogą,
 * więc od siebie różni je tylko ciało: głową w dół czy w górę, inface czy outface, i gdzie to się zmienia.
 *
 * `radius`: biodra od osi. Najszerzej, jak mieści się przy szybie całe ciało w KAŻDYM z ośmiu Snake'ów z filmu, bez odsuwania się
 * w pojedynczych miejscach. `height`: biodra nad siatką, `seconds`: od pierwszej linii do ostatniej; jedno i drugie ze środka lotów.
 */
export const PATTERN = { radius: 1.2, height: 1.6, seconds: 5 };

/** Wzorzec jako sama droga: miejsce i chwila co `step` sekund. `width` < 1 = ta sama linia węziej, w tym samym tempie. */
function patternWay(width, step) {
  const line = snakeLine(PATTERN.radius * width);
  const whole = snakeLine(PATTERN.radius);
  const speed = (whole.marks[6] - whole.marks[0]) / PATTERN.seconds;
  const lasts = line.length / speed;
  const spans = Math.round(lasts / step);
  const at = (s) => {
    const { x, z } = line.at(Math.min(line.length, s));
    return { x: mm(x), y: PATTERN.height, z: mm(z) };
  };
  return { line, speed, points: Array.from({ length: spans + 1 }, (_, i) => ({ t: mm((i * lasts) / spans), s: (i * line.length) / spans, at: at((i * line.length) / spans) })) };
}

/** Linia wzorca bez ciała, do pokazania w scenie obok lotu. */
export const patternLine = () => defineClip({ id: 'wzorzec-snake', waypoints: patternWay(1, 0.2).points.map(({ t, at }) => ({ t, at })) });

/** Czy obok tego Toru pokazać wzorzec: lot z kodem Snake'a. Sam wzorzec na tej linii leży. */
export const followsPattern = ({ meta }) => /^S-\d/.test(meta?.source?.code ?? '') && !meta.source.pattern;

/**
 * Wspólny wzorzec z ciałem ze Snake'a (`readSnake`): `{ clip, radius, way, seconds, marks, turns }`; `marks` = sekundy, w których
 * wzorzec mija miejsca figury, `turns` = od której do której sekundy trwa każdy róg. Droga i czas nie zależą od lotu: w każdym
 * miejscu linii ciało jest takie, jakie flyer miał w tym samym miejscu swojego Snake'a.
 */
export function referenceSnake({ raw, clip, flown, marks, baseOf }, { width = 1, step = 0.2 } = {}) {
  const { line, speed, points } = patternWay(width, step);
  const [start, end] = [marks[0], marks[6]];
  const own = wayOf(flown.slice(start, end + 1)) / (end - start); // metrów lotu na wiersz

  // Ile drogi flyer zrobił do każdej chwili; w piruecie w środku trochę czasu zamiast drogi.
  const gone = [0];
  for (let k = 1; k < flown.length; k += 1) gone.push(gone[k - 1] + wayOf(flown.slice(k - 1, k + 1)) + EASY * STEP);
  /** Miejsce na linii → chwila lotu (wiersz, z ułamkiem): między tymi samymi miejscami figury, ta sama część drogi. */
  const momentOf = (s) => {
    if (s <= line.marks[0]) return start - (line.marks[0] - s) / own;
    if (s >= line.marks[6]) return end + (s - line.marks[6]) / own;
    const n = line.marks.findIndex((m, i) => m <= s && s < line.marks[i + 1]);
    const [a, b] = [marks[n], marks[n + 1]];
    const wanted = gone[a] + ((s - line.marks[n]) / (line.marks[n + 1] - line.marks[n])) * (gone[b] - gone[a]);
    let k = a;
    while (k < b - 1 && gone[k + 1] < wanted) k += 1;
    return k + (wanted - gone[k]) / (gone[k + 1] - gone[k]);
  };
  // Gęsto po drodze: każdy odcinek ma się inaczej do tego z filmu, więc tempo ruchów ciała przechodzi między nimi łagodnie.
  const fine = Math.round(line.length / speed / STEP);
  const along = Array.from({ length: fine + 1 }, (_, i) => (i * line.length) / fine);
  const moments = bell(along.map(momentOf), 6);
  const rows = along.map((s, i) => ({ own: flown[Math.min(flown.length - 1, Math.max(0, Math.round(moments[i])))], at: line.at(s) }));

  // O ile obrócić ciało: tam, gdzie leci się szeroko, zwrot do osi zostaje ten sam, a przez środek różnica przechodzi równo.
  const turns = rows.map(({ own: r, at }) => (r.radius > WIDE && Math.hypot(at.x, at.z) > Math.min(WIDE, line.radius * 0.6) ? short(azimuth(at) - azimuth(r.at)) : null));
  const known = turns.flatMap((v, i) => (v === null ? [] : [i]));
  let spun = turns[known[0]];
  const shift = bell(rows.map((_, i) => {
    const next = known.find((j) => j >= i) ?? known.at(-1);
    const prev = known.findLast((j) => j <= i) ?? known[0];
    const share = next === prev ? 0 : (i - prev) / (next - prev);
    spun += short(turns[prev] + short(turns[next] - turns[prev]) * share - spun);
    return spun;
  }), 5);

  const waypoints = points.map(({ t, s, at }) => {
    const i = Math.min(fine, Math.round((s / line.length) * fine));
    const { own: r } = rows[i];
    const { poseId } = poseIdAt(clip, r.from);
    return { t, at, poseId, ...waypointTurn(about(shift[i]).multiply(r.turn), baseOf(poseId), r.pose) };
  });
  // Pochodzenie bez filmu: wzorzec nie jest już lotem z nagrania i nie ma lecieć obok niego.
  const { code, labels } = raw.meta?.source ?? {};
  const made = defineClip({ ...raw, closed: false, waypoints, meta: { source: { ...(code && { code }), ...(labels && { labels }), pattern: width } } });
  const when = (s) => mm(s / speed);
  const way = line.marks[6] - line.marks[0];
  // Bez pomiaru na Torze: to zawsze ta sama linia, a za wąska mogłaby już nie dać się odczytać jako Snake.
  return { clip: made, radius: line.radius, way, seconds: way / speed, turns: line.turns.map((turn) => turn.map(when)), marks: line.marks.map(when) };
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
