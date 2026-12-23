import * as THREE from 'three';
import {
  CHAMBER,
  FLYER_REACH_H,
  FLYER_REACH_DOWN,
  FLIGHT_CEILING,
  FLIGHT_ORIGIN,
} from '../scene/dimensions.js';
import { poseExtent, supportAt, minSupport } from '../scene/rig.js';
import { frontAngle, angleTo, headingTo } from './facing.js';
import { blendPoses, deg, checkOverrides } from '../poses/schema.js';
import { headingAt, wrap } from './orientation.js';

/**
 * Tor lotu jako dane.
 *
 * Klip to lista waypointów: kiedy (`t`), gdzie (`at`) i jak flyer jest
 * obrócony w tunelu (`body`, dziedziczone jak `poseId`). Wszystko inne — narysowana linia, ruch przy odtwarzaniu,
 * wzorce zawodnicze — z tego wynika. Jedna reprezentacja, więc narysowany tor
 * jest z definicji tym, po którym postać leci.
 *
 * ## Dlaczego kartezjańsko, a nie biegunowo
 *
 * Interpolacja między dwoma waypointami w promieniu i kącie zamienia PROSTĄ
 * W ŁUK: lot na ukos przez komorę wyszedłby zakrzywiony. Zmierzone na
 * kontrolce negatywnej: 0,59 m odchyłki. Matematyka biegunowa zostaje wewnątrz
 * generatorów wzorców, gdzie okrąg jest naturalny.
 *
 * ## Dlaczego Catmull-Rom centripetal
 *
 * Liniowy lerp po zapieczonych waypointach zamienia carving w wielokąt — przy 12
 * waypointach na obrót odchyłka od okręgu rośnie z 1,7 mm do 34 mm. Wariant
 * centripetal trzyma okrąg okrągłym i nie przestrzeliwuje na ciasnych
 * zakrętach. Gotowe w three, nie piszemy własnego.
 *
 * ## Dlaczego pętla musi być zadeklarowana
 *
 * Zmierzone na okręgu o promieniu 1 m: krzywa OTWARTA odchyla się od okręgu
 * o 20,9 mm przy 12 waypointach, i cała ta odchyłka siedzi w dwóch skrajnych
 * przęsłach — na końcach three dokłada fantomowy punkt kontrolny. Ta sama
 * krzywa ZAMKNIĘTA: 1,7 mm. Carving bez `closed` miałby widoczny kant dokładnie
 * w miejscu domknięcia okręgu.
 *
 * Zmierzona gęstość waypointów na obrót (odchyłka od okręgu, klip zamknięty):
 * 8 -> 8,5 mm, 12 -> 1,7 mm, 16 -> 0,55 mm, 24 -> 0,11 mm. 12 wystarcza
 * z zapasem i zostaje edytowalne ręcznie.
 *
 * `at` opisuje BIODRA flyera, tak samo jak dotychczasowe `FLIGHT_ALTITUDE` —
 * stąd zacisk uwzględniający zasięg kończyn, patrz `FLYER_REACH`.
 */

/**
 * Dokąd wolno postawić biodra, żeby sylwetka DOTYKAŁA szyby, a nie przez nią
 * przechodziła. Granica jest więc dokładnie tam, gdzie najdalszy punkt ciała
 * muska szybę — o to chodzi w lataniu przy ścianie.
 *
 * Wersja zachowawcza, na wypadek gdy pozycja nie jest znana (np. generatory
 * wzorców). Mając pozę, `flightLimit(pose)` daje granicę tej jednej sylwetki
 * i pozwala podlecieć bliżej.
 */
export const FLIGHT_LIMIT = {
  radius: CHAMBER.radius - FLYER_REACH_H,
  bestRadius: CHAMBER.radius - FLYER_REACH_H,
  radiusFor: () => CHAMBER.radius - FLYER_REACH_H,
  minY: FLYER_REACH_DOWN,
  maxY: FLIGHT_CEILING,
};

/**
 * Granica lotu dla konkretnej pozycji.
 *
 * Zmiana pozycji NIE przesuwa istniejących waypointów: przeliczanie zapisanego toru
 * pod nową sylwetkę po cichu zmieniałoby figurę, o którą nikt nie prosił.
 * Waypoint ułożona w head-down przy samej szybie może więc po przełączeniu na
 * back-fly wystawać — i to widać, zamiast dziać się niezauważenie.
 */
export function flightLimit(pose) {
  if (!pose) return FLIGHT_LIMIT;
  const extent = poseExtent(pose);
  return {
    /** Najgorszy kierunek — używany tam, gdzie obrót flyera nie jest znany. */
    radius: Math.max(0, CHAMBER.radius - extent.horizontal),
    /** Najciaśniejszy kierunek, czyli najdalej, dokąd ta pozycja w ogóle sięga. */
    bestRadius: Math.max(0, CHAMBER.radius - minSupport(pose)),
    /**
     * Promień przy locie zwróconym tak, że na zewnątrz idzie kierunek `outward`
     * (stopnie, układ postaci). Sylwetka nie jest okrągła: belly sięga 0,93 m
     * wzdłuż ciała i 0,45 m w bok, więc lecąc bokiem wolno podejść pół metra
     * bliżej szyby.
     */
    radiusFor: (outward) => Math.max(0, CHAMBER.radius - supportAt(pose, outward)),
    minY: extent.down,
    maxY: FLIGHT_CEILING,
  };
}

/**
 * Granica lotu dla JEDNEGO waypointu — liczona z sylwetki tego waypointu.
 *
 * Waypoint może mieć własne strojenie (`tune`), a strojenie potrafi rozstawić
 * ciało szerzej niż poza wybrana w panelu — zmierzone do 98 mm zależnie od
 * kierunku. Wspólna granica pozwalałaby wtedy postawić waypoint za blisko szyby,
 * i to niewidocznie: na ekranie waypoint siedzi tam, gdzie go puściłeś.
 *
 * Zostaje granica ZACHOWAWCZA (`flightLimit`), bez promienia kierunkowego:
 * `radiusFor` bywa luźniejszy i opiera się na zgadywanym kierunku "na zewnątrz",
 * a ceną pomyłki jest sylwetka w szybie.
 */
export function waypointLimit(clip, index, poseOf, fallback = null) {
  const pose = poseOf?.(clip, index) ?? fallback;
  return pose ? flightLimit(pose) : FLIGHT_LIMIT;
}

/**
 * Największy promień, jaki wzorzec o danym zwrocie zmieści w komorze.
 *
 * Zwrot przesądza, która część ciała jest zwrócona do szyby, a więc ile miejsca
 * zabiera: przy inface na zewnątrz idą plecy, przy outface klatka piersiowa,
 * przy locie stycznym — bok.
 */
export function radiusForFacing(limit, pose, facing) {
  if (!pose || !limit.radiusFor) return limit.radius;
  const front = frontAngle(pose);
  if (front === null) return limit.radius;

  const deg = THREE.MathUtils.radToDeg(front);
  if (facing === 'inface') return limit.radiusFor(deg - 180);
  if (facing === 'outface') return limit.radiusFor(deg);
  // Stycznie: bok może być którykolwiek, więc bierzemy ciaśniejszy z dwóch.
  if (facing === 'tangent') return Math.min(limit.radiusFor(deg - 90), limit.radiusFor(deg + 90));
  return limit.radius;
}

/** Tryby zwrotu ciała. Patrz `facing.js` — kąt liczy się z aktualnej pozy. */
export const FACINGS = {
  tangent: 'Wzdłuż toru',
  inface: 'Do środka',
  outface: 'Do ściany',
  fixed: 'Ręcznie',
};

/**
 * Buduje klip, sprawdzając literówki i braki. Głośny błąd zamiast cichego NaN:
 * jeden waypoint z `at: { x, z }` bez `y` przesunęłaby całą krzywą w nieskończoność,
 * a na ekranie flyer po prostu znika.
 */
export function defineClip(clip) {
  if (!clip.id) throw new Error('Klip wymaga pola `id`.');
  const waypoints = clip.waypoints;
  if (!Array.isArray(waypoints) || waypoints.length === 0) {
    throw new Error(`Klip "${clip.id}": \`waypoints\` musi być niepustą listą waypointów.`);
  }

  let previous = -Infinity;
  for (const [i, waypoint] of waypoints.entries()) {
    if (!Number.isFinite(waypoint.t)) {
      throw new Error(`Klip "${clip.id}", waypoint ${i}: \`t\` musi być liczbą.`);
    }
    // Rosnąco i ŚCIŚLE: dwa waypointy w tym samym czasie to dzielenie przez zero
    // przy szukaniu miejsca na krzywej.
    if (waypoint.t <= previous) {
      throw new Error(
        `Klip "${clip.id}", waypoint ${i}: czas ${waypoint.t} nie jest większy od poprzedniego ${previous}.`
      );
    }
    previous = waypoint.t;

    for (const axis of ['x', 'y', 'z']) {
      if (!Number.isFinite(waypoint.at?.[axis])) {
        throw new Error(`Klip "${clip.id}", waypoint ${i}: \`at.${axis}\` musi być liczbą.`);
      }
    }

    if (waypoint.tune !== undefined) {
      if (typeof waypoint.tune !== 'object' || waypoint.tune === null) {
        throw new Error(
          `Klip "${clip.id}", waypoint ${i}: \`tune\` musi być obiektem { body, joints }.`
        );
      }
      // Ta sama biała lista stawów co przy pełnej pozie: zły staw ma krzyczeć
      // tutaj, a nie dopiero przy zapisie pozycji, w zupełnie innym miejscu.
      checkOverrides(`Klip "${clip.id}", waypoint ${i}`, waypoint.tune);
    }

    if (waypoint.facing && !FACINGS[waypoint.facing]) {
      throw new Error(
        `Klip "${clip.id}", waypoint ${i}: nieznany zwrot "${waypoint.facing}". ` +
          `Dostępne: ${Object.keys(FACINGS).join(', ')}.`
      );
    }
  }

  if (clip.facing && !FACINGS[clip.facing]) {
    throw new Error(
      `Klip "${clip.id}": nieznany zwrot "${clip.facing}". ` +
        `Dostępne: ${Object.keys(FACINGS).join(', ')}.`
    );
  }

  // Zamknięta krzywa Catmull-Rom potrzebuje trzech punktów; przy dwóch
  // „pętla" i tak byłaby odcinkiem tam i z powrotem.
  if (clip.closed && waypoints.length < 3) {
    throw new Error(`Klip "${clip.id}": pętla wymaga co najmniej 3 waypointów, jest ${waypoints.length}.`);
  }

  return {
    // `id` identyfikuje, `label` jest dla człowieka. Domyślnie to samo, ale to
    // dwa różne pola — inaczej baza odziedziczy niejasność, kto jest kluczem.
    label: clip.id,
    closed: false,
    // Nowy tor nie niesie reguły: kurs jest daną na waypointach. Każdy zapisany
    // tor ma `facing` jawnie (`clipToJSON`), więc ta wartość nie zmienia
    // znaczenia niczego, co już leży w bazie.
    facing: 'fixed',
    aimAt: 'axis',
    ...clip,
    waypoints: waypoints.map((k) => ({ ...k, at: { ...k.at } })),
  };
}

/** Klip startowy: jeden waypoint w osi tunelu, czyli postać stoi w miejscu. */
export const emptyClip = () =>
  defineClip({ id: 'tor', label: 'Tor', waypoints: [{ t: 0, at: { ...FLIGHT_ORIGIN } }] });

/**
 * Miejsce flyera w szyku formacji (`src/scene/formations.js`) — środek, o który
 * przesuwa się jego WŁASNY tor, żeby dostać pozycję w prawdziwej komorze.
 *
 * `at` na waypointach toru zostaje LOKALNY względem tego miejsca — dzięki temu ten
 * sam zapisany tor wygląda tak samo w locie solo (origin zerowy) i w formacji
 * (przesunięty). Ale ściana komory jest jedna, na osi tunelu, więc zacisk musi
 * sprawdzać PRAWDZIWĄ pozycję (`at + origin`), nie odległość od samego origin —
 * inaczej flyer przesunięty na bok mógłby przelecieć przez szybę, bo jego
 * WŁASNY promień od origin wciąż mieściłby się w limicie.
 */
const ORIGIN_ZERO = Object.freeze({ x: 0, z: 0 });

/**
 * Zacisk do wnętrza komory. Poziomo skalowany, nie obcinany po osiach —
 * obcięcie x i z osobno wypchnęłoby punkt na róg kwadratu, czyli POZA okrąg.
 */
export function clampToChamber(at, limit = FLIGHT_LIMIT, outward = null, origin = ORIGIN_ZERO) {
  const y = THREE.MathUtils.clamp(at.y, limit.minY, limit.maxY);
  const wx = at.x + origin.x;
  const wz = at.z + origin.z;
  const r = Math.hypot(wx, wz);
  const room = outward === null ? limit.radius : limit.radiusFor(outward);
  if (r <= room) return { x: at.x, y, z: at.z };
  const k = room / r;
  return { x: wx * k - origin.x, y, z: wz * k - origin.z };
}

/**
 * Kierunek "na zewnątrz" w układzie postaci: azymut od osi komory do flyera
 * minus jego obrót w komorze.
 *
 * Obrót liczony z ŻĄDANEGO miejsca, jednym przebiegiem. Zależność jest bowiem
 * kołowa — obrót zależy od pozycji, a dozwolona pozycja od obrotu — i domykanie
 * jej iteracyjnie kosztowałoby więcej, niż jest warte: różnica jest rzędu
 * milimetrów przy samej granicy.
 */
function outwardAngle(clip, index, at, pose, origin = ORIGIN_ZERO) {
  if (!pose) return null;
  const wx = at.x + origin.x;
  const wz = at.z + origin.z;
  if (Math.hypot(wx, wz) < 1e-9) return null;
  const azimuth = THREE.MathUtils.radToDeg(Math.atan2(wx, wz));
  // Ten sam kurs, który narysuje `sampleClip` — z danych toru, nie z reguły.
  // Zacisk liczony z innego obrotu niż rysowany wpuszczałby sylwetkę w szybę.
  return azimuth - headingAt(clip, index);
}

/** Środek toru — punkt, wokół którego skaluje się jego wielkość. */
function centroid(waypoints) {
  const sum = waypoints.reduce(
    (acc, k) => ({ x: acc.x + k.at.x, y: acc.y + k.at.y, z: acc.z + k.at.z }),
    { x: 0, y: 0, z: 0 }
  );
  return { x: sum.x / waypoints.length, y: sum.y / waypoints.length, z: sum.z / waypoints.length };
}

/** Wielkość toru: najdalszy waypoint od jego środka. Turn w miejscu ma zero. */
export function clipSize(clip) {
  const middle = centroid(clip.waypoints);
  let size = 0;
  for (const k of clip.waypoints) {
    size = Math.max(size, Math.hypot(k.at.x - middle.x, k.at.y - middle.y, k.at.z - middle.z));
  }
  return size;
}

/**
 * Skaluje cały tor do zadanej wielkości, wokół jego środka.
 *
 * Suwak jest BEZWZGLĘDNY, nie przyrostowy: podaje docelową wielkość, a nie
 * mnożnik. Dzięki temu przeciąganie tam i z powrotem wraca dokładnie tam, gdzie
 * było, zamiast kumulować zaokrąglenia.
 */
export function scaleClipTo(clip, size, limit = FLIGHT_LIMIT, pose = null, origin = ORIGIN_ZERO) {
  const current = clipSize(clip);
  if (current < 1e-6) return clip;

  const factor = size / current;
  const middle = centroid(clip.waypoints);
  const scaled = {
    ...clip,
    waypoints: clip.waypoints.map((k) => ({
      ...k,
      at: {
        x: middle.x + (k.at.x - middle.x) * factor,
        y: middle.y + (k.at.y - middle.y) * factor,
        z: middle.z + (k.at.z - middle.z) * factor,
      },
    })),
  };

  return {
    ...scaled,
    waypoints: scaled.waypoints.map((k, i) => ({
      ...k,
      at: clampToChamber(k.at, limit, outwardAngle(scaled, i, k.at, pose, origin), origin),
    })),
  };
}

/** Średni czas przęsła — także czas przęsła domykającego pętlę. */
function meanSpan(waypoints) {
  return waypoints.length < 2 ? 1 : (waypoints[waypoints.length - 1].t - waypoints[0].t) / (waypoints.length - 1);
}

/** Ile trwa cały klip. W pętli doliczone przęsło powrotne na start. */
export function clipDuration(clip) {
  const { waypoints } = clip;
  if (waypoints.length < 2) return 0;
  const open = waypoints[waypoints.length - 1].t - waypoints[0].t;
  return clip.closed ? open + meanSpan(waypoints) : open;
}

/**
 * Krzywa przez wszystkie waypointy. `null`, gdy nie ma po czym lecieć: jeden
 * waypoint albo wszystkie waypointy w jednym punkcie (turn w miejscu — obraca się
 * sam zwrot, pozycja stoi).
 *
 * Klipy są niezmienne (edycja tworzy nowy obiekt), więc cache po tożsamości
 * jest poprawny i oszczędza budowania krzywej w każdym waypoincie animacji.
 */
const curves = new WeakMap();

export function clipCurve(clip) {
  if (curves.has(clip)) return curves.get(clip);

  let curve = null;
  const { waypoints } = clip;
  if (waypoints.length >= 2 && !isStationary(waypoints)) {
    const points = waypoints.map((k) => new THREE.Vector3(k.at.x, k.at.y, k.at.z));
    curve = new THREE.CatmullRomCurve3(points, clip.closed, 'centripetal');
  }

  curves.set(clip, curve);
  return curve;
}

/** Czy wszystkie waypointy stoją w tym samym punkcie. */
function isStationary(waypoints) {
  const [first] = waypoints;
  return waypoints.every(
    (k) =>
      Math.abs(k.at.x - first.at.x) < 1e-9 &&
      Math.abs(k.at.y - first.at.y) < 1e-9 &&
      Math.abs(k.at.z - first.at.z) < 1e-9
  );
}

/**
 * Gdzie na krzywej wypada chwila `t`.
 *
 * Czas mapuje się na parametr krzywej PRZEZ NUMER KLATKI, nie przez długość
 * łuku: dzięki temu w `waypoints[i].t` wychodzi dokładnie `waypoints[i].at`, bo krzywa
 * Catmull-Rom przechodzi przez swoje punkty kontrolne przy u = i/przęsła.
 * `getPointAt` (po długości łuku) tej równości NIE daje.
 *
 * Pętla ma o jedno przęsło więcej niż klip otwarty — to powrotne, z ostatniego
 * waypointu na pierwszy.
 */
function locate(clip, t) {
  const { waypoints } = clip;

  /*
   * Jeden waypoint to STAN DOMYŚLNY, nie przypadek brzegowy: pozycje statyczne
   * buduje się właśnie tak, bez żadnego ruchu. Nie ma wtedy przęsła, więc nie
   * ma czego szukać — a szukanie sięgało po `waypoints[i + 1]`, czyli po nieistniejącą
   * waypoint. Rzucony wyjątek zabijał pętlę `useFrame`, a z nią całą scenę:
   * zamiast tunelu był czarny ekran.
   */
  if (waypoints.length < 2) return { i: 0, frac: 0, spans: 1, time: waypoints[0].t };

  const spans = clip.closed ? waypoints.length : waypoints.length - 1;

  if (clip.closed) {
    const duration = clipDuration(clip);
    const wrapped = waypoints[0].t + (((t - waypoints[0].t) % duration) + duration) % duration;
    let i = waypoints.length - 1;
    while (i > 0 && waypoints[i].t > wrapped) i--;
    const start = waypoints[i].t;
    const span = i === waypoints.length - 1 ? meanSpan(waypoints) : waypoints[i + 1].t - start;
    return { i, frac: span > 0 ? (wrapped - start) / span : 0, spans, time: wrapped };
  }

  const time = THREE.MathUtils.clamp(t, waypoints[0].t, waypoints[waypoints.length - 1].t);
  let i = 0;
  while (i < waypoints.length - 2 && waypoints[i + 1].t <= time) i++;
  const span = waypoints[i + 1].t - waypoints[i].t;
  return { i, frac: span > 0 ? (time - waypoints[i].t) / span : 0, spans, time };
}

/** Pozycja na torze w chwili `t`. */
export function positionAt(clip, t) {
  const { waypoints } = clip;
  const curve = clipCurve(clip);
  if (!curve) return { ...waypoints[0].at };

  const { i, frac, spans } = locate(clip, t);
  // Przęsło między dwoma waypointami w tym samym miejscu (przestój w Sekwencji,
  // obrót w miejscu) ma stać. Centripetal Catmull-Rom robi tam pętelkę kilku cm,
  // bo styczne sąsiednich przęseł nie znikają. 1e-6, nie równość: przesunięcia
  // doklejenia dokładają szum zmiennoprzecinkowy.
  const n = waypoints.length;
  const j = clip.closed ? (i + 1) % n : Math.min(i + 1, n - 1);
  const a = waypoints[i].at;
  const b = waypoints[j].at;
  if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6) return { ...a };
  const p = curve.getPoint((i + frac) / spans);
  return { x: p.x, y: p.y, z: p.z };
}

/**
 * Czas na torze najbliżej punktu — klik w linię w widoku Sekwencji przewija
 * tam czas (A2, C1). Przęsła liczone jak odcinki między waypointami: kilka cm
 * różnicy względem krzywej nie zmienia, który moment się wybiera.
 */
export function timeNearPoint(clip, point) {
  const w = clip.waypoints;
  if (w.length < 2) return w[0].t;
  const spans = clip.closed ? w.length : w.length - 1;
  const end = w[0].t + clipDuration(clip);
  let best = { d: Infinity, t: w[0].t };
  for (let i = 0; i < spans; i++) {
    const a = w[i];
    const b = w[(i + 1) % w.length];
    const tb = i + 1 < w.length ? b.t : end;
    const ab = { x: b.at.x - a.at.x, y: b.at.y - a.at.y, z: b.at.z - a.at.z };
    const len2 = ab.x ** 2 + ab.y ** 2 + ab.z ** 2;
    const dot = (point.x - a.at.x) * ab.x + (point.y - a.at.y) * ab.y + (point.z - a.at.z) * ab.z;
    const u = len2 > 0 ? Math.max(0, Math.min(1, dot / len2)) : 0;
    const d = Math.hypot(a.at.x + ab.x * u - point.x, a.at.y + ab.y * u - point.y, a.at.z + ab.z * u - point.z);
    if (d < best.d) best = { d, t: a.t + (tb - a.t) * u };
  }
  return best.t;
}

/**
 * Najkrótsza droga między dwoma kątami w stopniach — bez skoku przez 180.
 *
 * Z jednym wyjątkiem, który tu jest regułą, a nie przypadkiem brzegowym:
 * „do środka" i „do ściany" są DOKŁADNIE 180 stopni od siebie, więc krótszej
 * strony nie ma — obie są równe. Bez rozstrzygnięcia decydował o tym szum
 * zmiennoprzecinkowy i zmieniał zdanie w środku przęsła, co dawało pojedynczy
 * pik o 164 stopnie: kadr w bok i z powrotem.
 *
 * Wybór jest stały i celowo w jedną stronę: wejście we fragment i wyjście z
 * niego obracają tak samo, więc flyer kręci się dalej, zamiast zawracać.
 * ponytail: stały kierunek; jeśli któraś figura ma się obracać w drugą stronę,
 * dołożyć wybór kierunku na waypoincie.
 */
const ANTIPODAL = 1e-6;

function shortestArc(from, to) {
  const delta = wrap(to - from);
  return from + (Math.abs(Math.abs(delta) - 180) < ANTIPODAL ? 180 : delta);
}

/** Cel celowania: oś tunelu na wysokości flyera albo zadany punkt. */
function aimTarget(clip, at) {
  return clip.aimAt === 'axis' ? { x: 0, y: at.y, z: 0 } : clip.aimAt;
}

/** Dokąd chciałby patrzeć tryb tego jednego waypointu, w podanym miejscu toru. */
function headingFor(clip, waypoint, at, time, pose) {
  const mode = waypoint.facing ?? clip.facing;
  const stored = waypoint.heading ?? 0;
  if (!pose) return stored;

  if (mode === 'inface' || mode === 'outface') {
    return headingTo(pose, at, aimTarget(clip, at), { away: mode === 'outface' }) ?? stored;
  }

  if (mode === 'tangent') {
    const ahead = positionAt(clip, time + 0.01);
    const front = frontAngle(pose);
    const along = angleTo(at, ahead);
    if (front === null || along === null) return stored;
    return THREE.MathUtils.radToDeg(along - front);
  }

  return stored;
}

const _euler = new THREE.Euler();
const _spin = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _turn = new THREE.Quaternion();
const _turnPart = new THREE.Quaternion();
const _turnSpin = new THREE.Quaternion();
const _turnBack = new THREE.Quaternion();
const _turnTo = new THREE.Quaternion();

/** Przód pozycji w stopniach (`frontAngle`); zero, gdy pozycja nie ma kierunku poziomego. */
export function frontDeg(pose) {
  const angle = pose ? frontAngle(pose) : null;
  return angle === null ? 0 : THREE.MathUtils.radToDeg(angle);
}

/**
 * Obrót, który zamienia pozycję `from` w pozycję `to` W TYM SAMYM MIEJSCU toru,
 * z głową w tę samą stronę.
 *
 * Belly to `pitch +90`, back to `pitch -90`. Przejście między tymi liczbami
 * wprost prowadzi przez zero, czyli przez sit-fly, a to jest INNY ruch niż
 * zamówiony. Belly-to-back jest beczką wokół osi PODŁUŻNEJ ciała. Tę beczkę
 * dostajemy, gdy ciało obracane jest tak, żeby przód pozycji (`frontAngle`)
 * patrzył dalej tam, gdzie patrzył, a przy belly i back te przody różnią się
 * o pół obrotu.
 *
 * `body` pozycji składa się w kolejności `XYZ` — tak jak w `rig.js` i w zasięgu
 * liczonym dla zacisku. Inna kolejność rysowałaby strojoną pozycję inaczej, niż
 * wygląda w katalogu.
 */
function poseTurn(from, to, out) {
  _turnSpin.setFromAxisAngle(_up, THREE.MathUtils.degToRad(frontDeg(from) - frontDeg(to)));
  _turnBack
    .setFromEuler(_euler.set(deg(from.body.pitch), deg(from.body.yaw), deg(from.body.roll)))
    .invert();
  _turnTo.setFromEuler(_euler.set(deg(to.body.pitch), deg(to.body.yaw), deg(to.body.roll)));
  return out.copy(_turnBack).multiply(_turnSpin).multiply(_turnTo);
}

const RULES = new Set(['inface', 'outface', 'tangent']);

/**
 * Stary tor: kurs liczony z reguły przy rysowaniu, a nie zapisany na waypointach.
 * `fixed` jest już nowym kształtem — kurs z danych, domyślnie zero.
 */
export const isLegacy = (clip) =>
  RULES.has(clip.facing) || clip.waypoints.some((waypoint) => RULES.has(waypoint.facing));

/**
 * Wypala stary tor w kurs: reguła `facing` raz, przy wczytaniu, i już nigdy.
 *
 * Każdy waypoint dostaje kurs policzony tą samą ścieżką, którą kiedyś rysowano
 * (`headingFor`) — na waypointach wynik jest więc dokładny. Z waypointów znika `facing`,
 * tor dostaje `fixed`: drugie wczytanie nie ma czego wypalać, a kurs poprawiony
 * ręcznie nie zostanie nadpisany regułą.
 *
 * Czego NIE przenosi: stary `tangent` na pętli pionowej dokładał pitch z ramy
 * toru, a sam kurs z reguły odwraca się tam o pół obrotu w punktach zwrotnych.
 * Kurs to obrót wokół pionu, więc taki tor wypala się z tym odwróceniem. W bazie
 * takiego toru nie ma, a nowy Eagle takich danych nie tworzy.
 *
 * Wymaga rezolwera pozycji, bo stary kurs od niej ZALEŻAŁ (`inface` odejmował
 * przód pozycji). Woła to `src/App.jsx` przy wczytaniu toru.
 */
export function bakeOrientation(clip, poseOf) {
  /*
   * Asekuracja: przejściowa wersja tej gałęzi trzymała na waypoincie kąty `body`,
   * a kurs był w ich `yaw`. Taki zapis (np. awaryjna kopia w przeglądarce)
   * przechodzi w `heading` zamiast przepaść na walidacji.
   */
  const waypoints = clip.waypoints.some((waypoint) => waypoint.body)
    ? clip.waypoints.map(({ body, ...waypoint }) =>
        body && Number.isFinite(body.yaw) && !Number.isFinite(waypoint.heading)
          ? { ...waypoint, heading: body.yaw }
          : waypoint
      )
    : clip.waypoints;
  const plain = waypoints === clip.waypoints ? clip : { ...clip, waypoints };
  if (!isLegacy(plain)) return plain;

  return {
    ...plain,
    facing: 'fixed',
    waypoints: plain.waypoints.map((waypoint, i) => {
      const { facing: _rule, ...rest } = waypoint;
      const pose = poseOf(plain, i);
      // Bez pozycji nie ma przodu do odjęcia — waypoint dziedziczy kurs z wcześniejszej.
      return pose ? { ...rest, heading: headingFor(plain, waypoint, waypoint.at, waypoint.t, pose) } : rest;
    }),
  };
}

/**
 * Pozycje na końcach przęsła, w którym leży chwila `t`, i postęp w nim — sceneria Niebo liczy
 * z nich prędkość spadania (spec 2026-10-07, D7). Te same reguły co w `sampleClip`: ostatni
 * waypoint toru otwartego nie ma następnika, pętla wraca na pierwszy.
 */
export function posesAt(clip, t, pose = null, { poseOf = null } = {}) {
  const { waypoints } = clip;
  const { i, frac } = locate(clip, t);
  const lastOpen = !clip.closed && i >= waypoints.length - 1;
  const iNext = lastOpen || waypoints.length < 2 ? i : (i + 1) % waypoints.length;
  return { a: poseOf ? poseOf(clip, i) : pose, b: poseOf ? poseOf(clip, iNext) : pose, frac };
}

/**
 * Pełna próbka toru: gdzie flyer jest, jak jest ułożony i jaką pozą.
 *
 * `poseOf(clip, index)` oddaje pozycję obowiązującą na waypoincie — własną albo
 * odziedziczoną z wcześniejszej (`poseIdAt`). Dzięki temu waypoint 1 może być belly,
 * a waypoint 2 back. Gdy rezolwer nie ma czego zwrócić, próbka NIE sięga już po
 * pozycję z panelu: ten fallback sprawiał, że zapisany tor renderował się inaczej
 * u autora niż u kursanta. Kto chce zapasu na goły tor w edytorze, dokłada go
 * we własnym `poseOf` — tak robi `src/App.jsx`.
 *
 * ## Dlaczego orientacja idzie kwaternionem, a nie kątami
 *
 * Belly to `pitch +90`, back to `pitch -90`. Mieszanie tych liczb wprost
 * przeprowadza postać przez zero, czyli przez sit-fly — a to jest INNY ruch niż
 * zamówiony. Belly-to-back jest obrotem wokół osi PODŁUŻNEJ ciała i slerp
 * złożonych orientacji trafia w niego sam: przy zwrocie do środka obrót
 * w komorze różni się wtedy o 180 stopni, więc złożenie obu obrotów wychodzi
 * dokładnie beczką, bez przechodzenia przez pozycję siedzącą.
 *
 * Gdy oba waypointy mają TĘ SAMĄ pozycję — czyli prawie zawsze — składamy wprost
 * z wygładzonego zwrotu, bo wtedy slerp i tak dałby to samo, a kąt zostaje
 * czytelną liczbą.
 */
export function sampleClip(clip, t, pose = null, { poseOf = null } = {}) {
  const { waypoints } = clip;
  const { i, frac, time } = locate(clip, t);
  const at = positionAt(clip, t);

  const lastOpen = !clip.closed && i >= waypoints.length - 1;
  const iNext = lastOpen || waypoints.length < 2 ? i : (i + 1) % waypoints.length;
  const poseA = poseOf ? poseOf(clip, i) : pose;
  const poseB = poseOf ? poseOf(clip, iNext) : pose;

  const orientation = new THREE.Quaternion();
  let blended = poseA;
  let blend = 0;
  let heading = 0;

  if (!poseA) {
    orientation.identity();
  } else {
    /*
     * Kurs z toru, ułożenie z pozycji: `Ry(kurs) · Euler_XYZ(body pozycji)` —
     * wzór starego trybu `fixed`. Kurs idzie liniowo po przęśle najkrótszą
     * drogą, więc równomiernie rozłożone 360 stopni kręci się równo.
     *
     * Przęsło, na którym zmienia się pozycja, niesie DWA obroty: przejazd toru
     * i przejście pozycji (`poseTurn` — beczka przy belly-back). Tor jedzie
     * z orientacją pozycji `A`, więc kurs końca przęsła cofamy o różnicę
     * przodów: `Ry(hB − Δ) · E(A) · T = Ry(hB) · E(B)` — na obu końcach
     * wychodzą dokładnie zapisane waypointy.
     */
    const changes = Boolean(poseB) && poseA !== poseB;
    /*
     * Ta sama Pozycja, tylko inaczej nastrojona na obu końcach (Tor z filmu: waypoint co 0,1 s, każdy
     * z własnymi kątami): to jeden ruch, nie zmiana Pozycji. Ciało obraca się najkrótszą drogą między
     * dwiema zapisanymi orientacjami, a stawy idą równo. Rozkład na kurs i `poseTurn` liczy przód
     * z pozy, a u ciała głową w dół przód stoi prawie pionowo i jego kurs skacze: obie części kręciły
     * się wtedy przeciwnie i awatar robił prawie pełny obrót między punktami odległymi o 33°.
     * Wygładzanie na krańcach zatrzymywało zaś ruch w każdym waypoincie, 10 razy na sekundę.
     * Tylko Tor z filmu (`meta.source` szkicu): ręczne Tory grają jak dotąd.
     */
    const retuned = changes && Boolean(clip.meta?.source) && poseIdAt(clip, i)?.poseId === poseIdAt(clip, iNext)?.poseId;
    const shift = changes && !retuned ? frontDeg(poseA) - frontDeg(poseB) : 0;
    const hA = headingAt(clip, i);
    const hEnd = headingAt(clip, iNext) - shift;
    heading = hA + (shortestArc(hA, hEnd) - hA) * frac;

    _euler.set(deg(poseA.body.pitch), deg(poseA.body.yaw), deg(poseA.body.roll));
    orientation
      .setFromEuler(_euler)
      .premultiply(_spin.setFromAxisAngle(_up, THREE.MathUtils.degToRad(retuned ? hA : heading)));

    if (retuned) {
      _euler.set(deg(poseB.body.pitch), deg(poseB.body.yaw), deg(poseB.body.roll));
      _turn.setFromEuler(_euler).premultiply(_spin.setFromAxisAngle(_up, THREE.MathUtils.degToRad(headingAt(clip, iNext))));
      orientation.slerp(_turn, frac);
      blend = frac;
      blended = blendPoses(poseA, poseB, blend);
    } else if (changes) {
      // Przejście pozycji rozkładamy na całe przęsło i wygładzamy na krańcach —
      // stawy i obrót mają ruszyć i stanąć łagodnie, a nie szarpnięciem.
      blend = frac * frac * (3 - 2 * frac);
      orientation.multiply(_turnPart.identity().slerp(poseTurn(poseA, poseB, _turn), blend));
      blended = blendPoses(poseA, poseB, blend);
    }
  }

  return {
    at,
    heading,
    orientation,
    pose: blended,
    blend,
    // Kierunek lotu na płaszczyźnie — potrzebny do oceny ciągłości toru.
    along: travelDirection(clip, time),
    waypoint: i,
    frac,
  };
}

const _from = { x: 0, z: 0 };

/** Kierunek lotu na płaszczyźnie poziomej. `null`, gdy flyer stoi. */
function travelDirection(clip, time) {
  const curve = clipCurve(clip);
  if (!curve) return null;

  const h = Math.max(clipDuration(clip) * 0.01, 1e-3);
  const before = positionAt(clip, time - h);
  const after = positionAt(clip, time + h);
  const dx = after.x - before.x;
  const dz = after.z - before.z;
  const speed = Math.hypot(dx, dz);
  if (speed < 1e-9) return null;

  _from.x = dx / speed;
  _from.z = dz / speed;
  return { x: _from.x, z: _from.z };
}

/* --- Edycje. Każda zwraca NOWY klip — historia cofania na tym stoi. --- */

export function moveWaypoint(clip, index, at, limit = FLIGHT_LIMIT, pose = null, origin = ORIGIN_ZERO) {
  const outward = outwardAngle(clip, index, at, pose, origin);
  const waypoints = clip.waypoints.map((k, i) =>
    i === index ? { ...k, at: clampToChamber(at, limit, outward, origin) } : k
  );
  return { ...clip, waypoints };
}

/**
 * Dokłada waypoint na końcu, w odstępie średniego przęsła, w tym samym miejscu
 * co ostatnia. W tym samym miejscu celowo: nowy waypoint ma być widoczny jako
 * uchwyt do przeciągnięcia, a nie zgadywać, dokąd chcesz lecieć.
 */
export function appendWaypoint(clip) {
  const last = clip.waypoints[clip.waypoints.length - 1];
  /*
   * Nowy waypoint NIE kopiuje `poseId` ani `tune` — dziedziczy je przez `poseIdAt`.
   * Kopiowanie robiło z punktu zmiany N powtórzeń, a wtedy późniejsza zmiana
   * pozycji na waypoincie 5 nie ruszała już waypointów 6+, choć użytkownik właśnie tego
   * oczekuje: pozycja obowiązuje od waypointu w przód.
   */
  const { poseId: _pose, tune: _tune, ...rest } = last;
  return {
    ...clip,
    waypoints: [...clip.waypoints, { ...rest, t: last.t + meanSpan(clip.waypoints), at: { ...last.at } }],
  };
}

/**
 * Wstawia waypointy wzorca za wskazanym waypointem toru.
 *
 * Kotwicą jest DOWOLNY waypoint, nie tylko ostatni: Eagle wpięty w środek toru
 * "do przodu i do tyłu" ma z tego miejsca wyprowadzić pętlę w górę i wrócić,
 * a tor ma lecieć dalej.
 *
 * Pierwszy waypoint wzorca ZNIKA — pokrywa się z kotwicą, a dwa waypointy w tym
 * samym punkcie znaczyłyby zerowy odstęp czasu, czego `defineClip` nie przyjmie.
 * Kotwica JEST wejściem we wzorzec.
 *
 * Wstawione waypointy nie niosą `poseId` ani `tune`, więc dziedziczą sylwetkę
 * z kotwicy (`poseIdAt`) — wzorzec zmienia kurs, nie ułożenie ciała.
 *
 * Tryb zwrotu wzorca schodzi na jego waypointu: to `facing: inface` czyni z okręgu
 * carving, więc odcinek musi go nieść sam, skoro tor dookoła niego ma własny.
 * `closed` wzorca przepada — pętlę ma tor, nie jego fragment.
 *
 * Rozmiar: generator dobiera go do komory, zakładając środek na osi tunelu.
 * Przesunięty na kotwicę wyszedłby za szybę, więc wzorzec jest ZMNIEJSZANY
 * względem kotwicy tak, żeby zmieścił się w całości. Lepiej mniejszy carving
 * niż carving przycięty do ściany, bo przycięty przestaje być okręgiem.
 */
export function insertPattern(clip, index, made, limit = FLIGHT_LIMIT, chamberOrigin = ORIGIN_ZERO) {
  const anchor = clip.waypoints[index];
  if (!anchor || made.waypoints.length < 2) return clip;

  const origin = made.waypoints[0].at;
  const rel = made.waypoints.map((k) => ({
    x: k.at.x - origin.x,
    y: k.at.y - origin.y,
    z: k.at.z - origin.z,
  }));
  const place = (d, scale) => ({
    x: anchor.at.x + d.x * scale,
    y: anchor.at.y + d.y * scale,
    z: anchor.at.z + d.z * scale,
  });
  const fits = (scale) =>
    rel.every((d) => {
      const at = place(d, scale);
      const inside = clampToChamber(at, limit, null, chamberOrigin);
      return (
        Math.abs(inside.x - at.x) < 1e-9 &&
        Math.abs(inside.y - at.y) < 1e-9 &&
        Math.abs(inside.z - at.z) < 1e-9
      );
    });

  // Kotwica poza komorą: nie ma czego skalować, każdy rozmiar jest zły.
  if (!fits(0)) return clip;

  /*
   * ponytail: bisekcja zamiast rozwiązania przecięcia z walcem wprost. Liczy się
   * RAZ na wstawienie, nie na waypoint, a równanie trzeba by napisać osobno dla
   * ściany i osobno dla pułapu. 24 kroki to jakieś 6e-8 metra.
   */
  let scale = 1;
  if (!fits(1)) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    scale = lo;
  }

  const t0 = made.waypoints[0].t;
  const span = made.waypoints[made.waypoints.length - 1].t - t0;
  /*
   * Kurs wzorca jedzie razem z nim. Waypoint 0 wzorca przepada — zastępuje ją
   * kotwica — więc pierwszy wstawiony waypoint dostaje kurs wpisany wprost
   * (Eagle niesie go tylko na waypoincie 0). Pierwszy waypoint gospodarza za wstawką
   * dostaje swój dawny kurs wprost: inaczej odziedziczyłaby kurs wzorca.
   * Wzorzec bez kursu (linia) niczego nie wpisuje i dziedziczy po gospodarzu.
   */
  const carries = made.waypoints.some((k) => Number.isFinite(k.heading));
  const inserted = made.waypoints.slice(1).map((k, i) => ({
    t: anchor.t + (k.t - t0),
    at: place(rel[i + 1], scale),
    ...(carries && (i === 0 || Number.isFinite(k.heading)) ? { heading: headingAt(made, i + 1) } : {}),
  }));
  const after = clip.waypoints.slice(index + 1).map((k, j) => ({
    ...k,
    t: k.t + span,
    ...(carries && j === 0 && !Number.isFinite(k.heading) ? { heading: headingAt(clip, index + 1) } : {}),
  }));

  return { ...clip, waypoints: [...clip.waypoints.slice(0, index + 1), ...inserted, ...after] };
}

/** Usuwa waypoint. Ostatniego nie da się usunąć — flyer musi gdzieś być. */
export function removeWaypoint(clip, index) {
  if (clip.waypoints.length < 2) return clip;
  const waypoints = clip.waypoints.filter((_, i) => i !== index);
  // Pętla poniżej trzech waypointów przestaje być pętlą.
  return { ...clip, closed: clip.closed && waypoints.length >= 3, waypoints };
}

/**
 * Zwrot (regułę) na wybranych waypointach; `null` oddaje je trybowi klipu.
 *
 * Reguła nie jest już rysowana — żyje wyłącznie jako wejście do wypalenia
 * starego toru. Zostaje, bo weryfikator buduje nią tory w starym kształcie.
 */
export function setWaypointFacing(clip, indices, facing) {
  const chosen = new Set(indices);
  const waypoints = clip.waypoints.map((k, i) => {
    if (!chosen.has(i)) return k;
    const { facing: _drop, ...rest } = k;
    return facing ? { ...rest, facing } : rest;
  });
  return { ...clip, waypoints };
}

/**
 * Kurs na waypoincie. Obowiązuje od tego waypointu w przód — tak jak `poseId` — więc
 * waypointy bez własnego kursu dziedziczą go dalej.
 */
export function setWaypointHeading(clip, index, value) {
  const waypoints = clip.waypoints.map((k, i) => (i === index ? { ...k, heading: value } : k));
  return { ...clip, waypoints };
}

/** Najmniejszy odstęp między klatkami (s): `defineClip` chce rosnących czasów, a krócej nikt nie zmieni pozycji. */
export const MIN_STEP = 0.1;

/**
 * Czas jednej klatki, z zaciskiem między sąsiadami; reszta stoi. Ostatnia może wyjść dalej i wtedy Tor
 * się wydłuża. Pierwsza jest początkiem Toru, więc się nie rusza. Setne sekundy, żeby zapis nie puchł.
 */
export function setWaypointTime(clip, index, t) {
  const w = clip.waypoints;
  if (index < 1 || !w[index]) return clip;
  const min = w[index - 1].t + MIN_STEP;
  const max = w[index + 1] ? w[index + 1].t - MIN_STEP : Infinity;
  // Sąsiedzi bliżej niż dwa odstępy (gęsty wzorzec): nie ma dokąd ruszyć.
  if (min > max) return clip;
  const next = Math.round(Math.min(max, Math.max(min, t)) * 100) / 100;
  return next === w[index].t ? clip : { ...clip, waypoints: w.map((k, i) => (i === index ? { ...k, t: next } : k)) };
}

/**
 * Strojenie przypisane do JEDNEGO waypointu.
 *
 * Bez tego "łokcie wyżej" dotyczyło całej nazwanej pozycji, więc dwa waypointy
 * tą samą pozycją były dosłownie tym samym obiektem — nie było czego mieszać.
 * `tune` ma kształt nadpisań z `tunable.js`, więc `applyOverrides` je zjada bez
 * tłumaczenia, a `blendPoses` przeprowadza kąty od waypointu do waypointu.
 *
 * Puste strojenie zdejmuje pole, żeby zapis nie puchł od pustych obiektów.
 */
export function setWaypointTune(clip, index, tune) {
  return {
    ...clip,
    waypoints: clip.waypoints.map((k, i) => {
      if (i !== index) return k;
      const { tune: _drop, ...rest } = k;
      return tune && Object.keys(tune).length ? { ...rest, tune } : rest;
    }),
  };
}

/**
 * Zdejmuje skasowaną pozycję ze wszystkich waypointów, razem z ich strojeniem.
 *
 * Osierocone `poseId` wygląda niewinnie: `poseOf` nie znajduje pozycji, waypoint
 * po cichu wraca do sylwetki zastępczej, ale lista waypointów nadal pokazuje kropkę
 * i stare id w tooltipie. Gorzej, że identyfikatory powstają z nazwy
 * (`custom-<slug>`), więc zapisanie NOWEJ pozycji pod tą samą nazwą wskrzesza
 * strojenie zbudowane dla zupełnie innej sylwetki.
 */
export function clearPoseFromClip(clip, poseId) {
  return clip.waypoints.some((k) => k.poseId === poseId)
    ? clip.waypoints.reduce((acc, k, i) => (k.poseId === poseId ? setWaypointPose(acc, i, null) : acc), clip)
    : clip;
}

/**
 * Ułożenie ciała na waypoincie, razem z domknięciem braku pozycji.
 *
 * `tune` to nadpisania liczone względem konkretnej pozycji, więc waypoint bez
 * przypisanej nie ma czego nadpisywać. Zamiast wyszarzać suwaki i kazać
 * najpierw kliknąć "Przypisz", waypoint dostaje pozycję z panelu — tę, którą
 * użytkownik i tak w tej chwili widzi na modelu. Skutek jest widoczny od razu:
 * kropka przy numerze waypointu i linia "Pozycja waypointu".
 */
export function tuneWaypoint(clip, index, poseId, tune) {
  // Przypinamy tylko wtedy, gdy na tym waypoincie nie obowiązuje ŻADNA pozycja — także
  // odziedziczona. Waypoint dziedzicząca dostaje samo `tune`, a `poseIdAt` skleja je
  // z pozycją z góry: nowy odcinek strojenia na tym samym ciele, bez nadmiarowego
  // punktu zmiany w danych.
  const withPose = poseIdAt(clip, index) ? clip : setWaypointPose(clip, index, poseId);
  return setWaypointTune(withPose, index, tune);
}

/**
 * Pozycja i strojenie zaznaczonego waypointu lądują na pozostałych waypointach.
 *
 * Stąd bierze się "ułóż ciało raz, na gotowym kursie": tor jest już wyznaczony,
 * a sylwetka rozchodzi się po nim jednym kliknięciem. `from` ogranicza zasięg
 * do waypointów od tego numeru w górę — bo waypoint bez strojenia znaczy "tu ciało
 * wygląda jak poza bazowa", więc "od czwartej ręce przy ciele" to inaczej
 * dwadzieścia osobnych ustawień.
 *
 * Kasuje przypisania pozycji na waypointach w zasięgu, więc przejście belly-back
 * trzeba potem ustawić od nowa — dlatego idzie przez historię i cofa się Ctrl+Z.
 */
export function applyWaypointToAll(clip, index, { from = 0 } = {}) {
  const source = clip.waypoints[index];
  if (!source) return clip;

  /*
   * Źródłem jest pozycja OBOWIĄZUJĄCA na waypoincie, nie tylko wpisana w nią wprost.
   * Waypoint dziedzicząca nie ma własnego `poseId`, a rozprowadzenie jej sylwetki
   * ma znaczyć "reszta toru wygląda jak tutaj" — nie "zdejmij pozycję ze
   * wszystkiego", co robiła poprzednia wersja czytająca `source.poseId` na wprost.
   */
  const effective = poseIdAt(clip, index);

  return {
    ...clip,
    waypoints: clip.waypoints.map((k, i) => {
      if (i < from) return k;
      const { tune: _t, poseId: _p, ...rest } = k;
      /*
       * Strojenie idzie WSPÓLNĄ referencją, nie kopią. Waypointy są niezmienne
       * (`setWaypointTune` podmienia obiekt, nigdy go nie grzebie), więc dzielenie
       * jest bezpieczne — i potrzebne: pozę cache'ujemy po tożsamości `tune`,
       * a 48 kopii znaczyło 48 rigów zamiast jednego.
       */
      return {
        ...rest,
        ...(effective?.poseId ? { poseId: effective.poseId } : {}),
        ...(effective?.tune ? { tune: effective.tune } : {}),
      };
    }),
  };
}

/**
 * Pozycja obowiązująca na waypoincie — własna albo odziedziczona z poprzedniej.
 *
 * `poseId` znaczy "OD tego waypointu w przód", więc w danych zostają wyłącznie punkty
 * zmiany, a nie N kopii tego samego identyfikatora. Brak pozycji na pierwszym waypoincie
 * to brak pozycji w ogóle (goły tor w edytorze), a NIE zaproszenie do sięgnięcia po
 * cokolwiek stoi w panelu — po tamtym fallbacku ten sam zapisany tor renderował się
 * inaczej u autora i u kursanta.
 *
 * Dziedziczy PARA (poseId, tune), nie samo `poseId`: sylwetka bez strojenia skakałaby
 * na granicy odcinka. Waypoint niosąca samo `tune` otwiera nowy odcinek na odziedziczonej
 * pozycji — stąd "sumowanie" strojeń wzdłuż toru.
 */
export function poseIdAt(clip, index) {
  let tune = null;
  for (let i = Math.min(index, clip.waypoints.length - 1); i >= 0; i -= 1) {
    const k = clip.waypoints[i];
    if (tune === null && k.tune) tune = k.tune;
    if (k.poseId) return { poseId: k.poseId, tune };
  }
  return null;
}

/** Pozycja przypisana do waypointu; `null` oddaje ją pozycji wybranej w panelu. */
export function setWaypointPose(clip, index, poseId) {
  const waypoints = clip.waypoints.map((k, i) => {
    if (i !== index) return k;
    /*
     * Zdjęcie pozycji zabiera też strojenie. `tune` to nadpisania liczone
     * względem KONKRETNEJ pozycji, więc bez niej nie znaczy nic — a zostawione,
     * odżywało po cichu przy następnym przypisaniu, i to na innej pozycji niż
     * powstało. Cofa się Ctrl+Z, jak każda edycja klipu.
     */
    const { poseId: _drop, tune: _tune, ...rest } = k;
    return poseId ? { ...rest, poseId, ...(k.tune ? { tune: k.tune } : {}) } : rest;
  });
  return { ...clip, waypoints };
}

/**
 * Pozycja kładziona na waypoint RAZEM z orientacją, która trzyma głowę tam, gdzie była.
 *
 * Orientacja jest daną toru, więc sama podmiana pozycji zmieniałaby wyłącznie
 * stawy: back położony na torze belly leżałby twarzą w dół. Tu przejście
 * pozycji (`poseTurn`, czyli beczka przy belly-back) wpisujemy w kąty — raz,
 * w chwili kliknięcia, tak jak robią to przyciski rozkładu.
 *
 * Obracamy KAŻDY waypoint, który tę pozycję dziedziczy (do następnego punktu
 * zmiany pozycji) i ma własne kąty — inaczej na carvingu, gdzie kąty ma każdy
 * waypoint, back obowiązywałby od tego waypointu, a obrót tylko na nim jednym.
 *
 * Pierwszy waypoint ZA zasięgiem, jeśli dziedziczył kąty, dostaje je wpisane
 * wprost — sprzed zmiany. Bez tego odziedziczyłaby już obrócone i zmiana na
 * jednym waypoincie ruszałaby sylwetkę dalej, niż sięga sama pozycja.
 */
export function setWaypointPoseTurned(clip, index, poseId, poseOf) {
  const next = setWaypointPose(clip, index, poseId);
  const from = poseOf(clip, index);
  const to = poseOf(next, index);
  if (!from || !to || from === to) return next;
  const shift = frontDeg(from) - frontDeg(to);
  if (Math.abs(shift) < 1e-9) return next;

  let end = index + 1;
  while (end < clip.waypoints.length && !clip.waypoints[end].poseId) end += 1;

  const waypoints = next.waypoints.map((k, i) => {
    if (i === end && !Number.isFinite(k.heading)) return { ...k, heading: headingAt(clip, i) };
    if (i < index || i >= end) return k;
    if (i !== index && !Number.isFinite(k.heading)) return k;
    return { ...k, heading: wrap(headingAt(clip, i) + shift) };
  });
  return { ...next, waypoints };
}

/** Pętla wymaga trzech waypointów — bez nich przełącznik nic nie robi. */
export const setClosed = (clip, closed) =>
  closed && clip.waypoints.length < 3 ? clip : { ...clip, closed };

/**
 * Tor jako czysty obiekt do zapisu. Krzywa, próbki i cache'e są POCHODNE —
 * liczą się z `waypoints` przy każdym wczytaniu, więc do bazy nie jadą.
 */
export function clipToJSON(clip) {
  return {
    id: clip.id,
    label: clip.label,
    closed: clip.closed,
    facing: clip.facing,
    aimAt: clip.aimAt,
    waypoints: clip.waypoints.map((k) => ({
      ...k,
      at: { ...k.at },
      // `at` był kopiowany, a `tune` szedł referencją — zapisany tor dzieliłby
      // wtedy strojenie z żywym klipem. Kopiujemy konsekwentnie.
      ...(k.tune ? { tune: structuredClone(k.tune) } : {}),
    })),
    ...(clip.meta ? { meta: structuredClone(clip.meta) } : {}),
  };
}
