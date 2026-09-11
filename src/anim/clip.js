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
import { bodyAt } from './orientation.js';

/**
 * Tor lotu jako dane.
 *
 * Klip to lista klatek kluczowych: kiedy (`t`), gdzie (`at`) i jak flyer jest
 * obrócony w tunelu (`body`, dziedziczone jak `poseId`). Wszystko inne — narysowana linia, ruch przy odtwarzaniu,
 * wzorce zawodnicze — z tego wynika. Jedna reprezentacja, więc narysowany tor
 * jest z definicji tym, po którym postać leci.
 *
 * ## Dlaczego kartezjańsko, a nie biegunowo
 *
 * Interpolacja między dwiema klatkami w promieniu i kącie zamienia PROSTĄ
 * W ŁUK: lot na ukos przez komorę wyszedłby zakrzywiony. Zmierzone na
 * kontrolce negatywnej: 0,59 m odchyłki. Matematyka biegunowa zostaje wewnątrz
 * generatorów wzorców, gdzie okrąg jest naturalny.
 *
 * ## Dlaczego Catmull-Rom centripetal
 *
 * Liniowy lerp po zapieczonych klatkach zamienia carving w wielokąt — przy 12
 * klatkach na obrót odchyłka od okręgu rośnie z 1,7 mm do 34 mm. Wariant
 * centripetal trzyma okrąg okrągłym i nie przestrzeliwuje na ciasnych
 * zakrętach. Gotowe w three, nie piszemy własnego.
 *
 * ## Dlaczego pętla musi być zadeklarowana
 *
 * Zmierzone na okręgu o promieniu 1 m: krzywa OTWARTA odchyla się od okręgu
 * o 20,9 mm przy 12 klatkach, i cała ta odchyłka siedzi w dwóch skrajnych
 * przęsłach — na końcach three dokłada fantomowy punkt kontrolny. Ta sama
 * krzywa ZAMKNIĘTA: 1,7 mm. Carving bez `closed` miałby widoczny kant dokładnie
 * w miejscu domknięcia okręgu.
 *
 * Zmierzona gęstość klatek na obrót (odchyłka od okręgu, klip zamknięty):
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
 * Zmiana pozycji NIE przesuwa istniejących klatek: przeliczanie zapisanego toru
 * pod nową sylwetkę po cichu zmieniałoby figurę, o którą nikt nie prosił.
 * Klatka ułożona w head-down przy samej szybie może więc po przełączeniu na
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
 * Największy promień, jaki wzorzec o danym zwrocie zmieści w komorze.
 *
 * Zwrot przesądza, która część ciała jest zwrócona do szyby, a więc ile miejsca
 * zabiera: przy inface na zewnątrz idą plecy, przy outface klatka piersiowa,
 * przy locie stycznym — bok.
 */
/**
 * Granica lotu dla JEDNEJ klatki — liczona z sylwetki tej klatki.
 *
 * Klatka może mieć własne strojenie (`tune`), a strojenie potrafi rozstawić
 * ciało szerzej niż poza wybrana w panelu — zmierzone do 98 mm zależnie od
 * kierunku. Wspólna granica pozwalałaby wtedy postawić klatkę za blisko szyby,
 * i to niewidocznie: na ekranie klatka siedzi tam, gdzie ją puściłeś.
 *
 * Zostaje granica ZACHOWAWCZA (`flightLimit`), bez promienia kierunkowego:
 * `radiusFor` bywa luźniejszy i opiera się na zgadywanym kierunku "na zewnątrz",
 * a ceną pomyłki jest sylwetka w szybie.
 */
export function keyLimit(clip, index, poseOf, fallback = null) {
  const pose = poseOf?.(clip, index) ?? fallback;
  return pose ? flightLimit(pose) : FLIGHT_LIMIT;
}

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
 * jedna klatka z `at: { x, z }` bez `y` przesunęłaby całą krzywą w nieskończoność,
 * a na ekranie flyer po prostu znika.
 */
export function defineClip(clip) {
  if (!clip.id) throw new Error('Klip wymaga pola `id`.');
  const keys = clip.keys;
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new Error(`Klip "${clip.id}": \`keys\` musi być niepustą listą klatek.`);
  }

  let previous = -Infinity;
  for (const [i, key] of keys.entries()) {
    if (!Number.isFinite(key.t)) {
      throw new Error(`Klip "${clip.id}", klatka ${i}: \`t\` musi być liczbą.`);
    }
    // Rosnąco i ŚCIŚLE: dwie klatki w tym samym czasie to dzielenie przez zero
    // przy szukaniu miejsca na krzywej.
    if (key.t <= previous) {
      throw new Error(
        `Klip "${clip.id}", klatka ${i}: czas ${key.t} nie jest większy od poprzedniego ${previous}.`
      );
    }
    previous = key.t;

    for (const axis of ['x', 'y', 'z']) {
      if (!Number.isFinite(key.at?.[axis])) {
        throw new Error(`Klip "${clip.id}", klatka ${i}: \`at.${axis}\` musi być liczbą.`);
      }
    }

    if (key.tune !== undefined) {
      if (typeof key.tune !== 'object' || key.tune === null) {
        throw new Error(
          `Klip "${clip.id}", klatka ${i}: \`tune\` musi być obiektem { body, joints }.`
        );
      }
      // Ta sama biała lista stawów co przy pełnej pozie: zły staw ma krzyczeć
      // tutaj, a nie dopiero przy zapisie pozycji, w zupełnie innym miejscu.
      checkOverrides(`Klip "${clip.id}", klatka ${i}`, key.tune);
    }

    if (key.facing && !FACINGS[key.facing]) {
      throw new Error(
        `Klip "${clip.id}", klatka ${i}: nieznany zwrot "${key.facing}". ` +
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
  if (clip.closed && keys.length < 3) {
    throw new Error(`Klip "${clip.id}": pętla wymaga co najmniej 3 klatek, jest ${keys.length}.`);
  }

  return {
    // `id` identyfikuje, `label` jest dla człowieka. Domyślnie to samo, ale to
    // dwa różne pola — inaczej baza odziedziczy niejasność, kto jest kluczem.
    label: clip.id,
    closed: false,
    facing: 'tangent',
    aimAt: 'axis',
    ...clip,
    keys: keys.map((k) => ({ ...k, at: { ...k.at } })),
  };
}

/** Klip startowy: jedna klatka w osi tunelu, czyli postać stoi w miejscu. */
export const emptyClip = () =>
  defineClip({ id: 'tor', label: 'Tor', keys: [{ t: 0, at: { ...FLIGHT_ORIGIN } }] });

/**
 * Zacisk do wnętrza komory. Poziomo skalowany, nie obcinany po osiach —
 * obcięcie x i z osobno wypchnęłoby punkt na róg kwadratu, czyli POZA okrąg.
 */
export function clampToChamber(at, limit = FLIGHT_LIMIT, outward = null) {
  const y = THREE.MathUtils.clamp(at.y, limit.minY, limit.maxY);
  const r = Math.hypot(at.x, at.z);
  const room = outward === null ? limit.radius : limit.radiusFor(outward);
  if (r <= room) return { x: at.x, y, z: at.z };
  const k = room / r;
  return { x: at.x * k, y, z: at.z * k };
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
function outwardAngle(clip, index, at, pose) {
  if (!pose) return null;
  if (Math.hypot(at.x, at.z) < 1e-9) return null;
  const azimuth = THREE.MathUtils.radToDeg(Math.atan2(at.x, at.z));
  // Ten sam obrót, który narysuje `sampleClip` — z danych toru, nie z reguły.
  // Zacisk liczony z innego obrotu niż rysowany wpuszczałby sylwetkę w szybę.
  return azimuth - ({ ...pose.body, ...bodyAt(clip, index) }.yaw ?? 0);
}

/** Środek toru — punkt, wokół którego skaluje się jego wielkość. */
function centroid(keys) {
  const sum = keys.reduce(
    (acc, k) => ({ x: acc.x + k.at.x, y: acc.y + k.at.y, z: acc.z + k.at.z }),
    { x: 0, y: 0, z: 0 }
  );
  return { x: sum.x / keys.length, y: sum.y / keys.length, z: sum.z / keys.length };
}

/** Wielkość toru: najdalsza klatka od jego środka. Turn w miejscu ma zero. */
export function clipSize(clip) {
  const middle = centroid(clip.keys);
  let size = 0;
  for (const k of clip.keys) {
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
export function scaleClipTo(clip, size, limit = FLIGHT_LIMIT, pose = null) {
  const current = clipSize(clip);
  if (current < 1e-6) return clip;

  const factor = size / current;
  const middle = centroid(clip.keys);
  const scaled = {
    ...clip,
    keys: clip.keys.map((k) => ({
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
    keys: scaled.keys.map((k, i) => ({
      ...k,
      at: clampToChamber(k.at, limit, outwardAngle(scaled, i, k.at, pose)),
    })),
  };
}

/** Średni czas przęsła — także czas przęsła domykającego pętlę. */
function meanSpan(keys) {
  return keys.length < 2 ? 1 : (keys[keys.length - 1].t - keys[0].t) / (keys.length - 1);
}

/** Ile trwa cały klip. W pętli doliczone przęsło powrotne na start. */
export function clipDuration(clip) {
  const { keys } = clip;
  if (keys.length < 2) return 0;
  const open = keys[keys.length - 1].t - keys[0].t;
  return clip.closed ? open + meanSpan(keys) : open;
}

/**
 * Krzywa przez wszystkie klatki. `null`, gdy nie ma po czym lecieć: jedna
 * klatka albo wszystkie klatki w jednym punkcie (turn w miejscu — obraca się
 * sam zwrot, pozycja stoi).
 *
 * Klipy są niezmienne (edycja tworzy nowy obiekt), więc cache po tożsamości
 * jest poprawny i oszczędza budowania krzywej w każdej klatce animacji.
 */
const curves = new WeakMap();

export function clipCurve(clip) {
  if (curves.has(clip)) return curves.get(clip);

  let curve = null;
  const { keys } = clip;
  if (keys.length >= 2 && !isStationary(keys)) {
    const points = keys.map((k) => new THREE.Vector3(k.at.x, k.at.y, k.at.z));
    curve = new THREE.CatmullRomCurve3(points, clip.closed, 'centripetal');
  }

  curves.set(clip, curve);
  return curve;
}

/** Czy wszystkie klatki stoją w tym samym punkcie. */
function isStationary(keys) {
  const [first] = keys;
  return keys.every(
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
 * łuku: dzięki temu w `keys[i].t` wychodzi dokładnie `keys[i].at`, bo krzywa
 * Catmull-Rom przechodzi przez swoje punkty kontrolne przy u = i/przęsła.
 * `getPointAt` (po długości łuku) tej równości NIE daje.
 *
 * Pętla ma o jedno przęsło więcej niż klip otwarty — to powrotne, z ostatniej
 * klatki na pierwszą.
 */
function locate(clip, t) {
  const { keys } = clip;

  /*
   * Jedna klatka to STAN DOMYŚLNY, nie przypadek brzegowy: pozycje statyczne
   * buduje się właśnie tak, bez żadnego ruchu. Nie ma wtedy przęsła, więc nie
   * ma czego szukać — a szukanie sięgało po `keys[i + 1]`, czyli po nieistniejącą
   * klatkę. Rzucony wyjątek zabijał pętlę `useFrame`, a z nią całą scenę:
   * zamiast tunelu był czarny ekran.
   */
  if (keys.length < 2) return { i: 0, frac: 0, spans: 1, time: keys[0].t };

  const spans = clip.closed ? keys.length : keys.length - 1;

  if (clip.closed) {
    const duration = clipDuration(clip);
    const wrapped = keys[0].t + (((t - keys[0].t) % duration) + duration) % duration;
    let i = keys.length - 1;
    while (i > 0 && keys[i].t > wrapped) i--;
    const start = keys[i].t;
    const span = i === keys.length - 1 ? meanSpan(keys) : keys[i + 1].t - start;
    return { i, frac: span > 0 ? (wrapped - start) / span : 0, spans, time: wrapped };
  }

  const time = THREE.MathUtils.clamp(t, keys[0].t, keys[keys.length - 1].t);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= time) i++;
  const span = keys[i + 1].t - keys[i].t;
  return { i, frac: span > 0 ? (time - keys[i].t) / span : 0, spans, time };
}

/** Pozycja na torze w chwili `t`. */
export function positionAt(clip, t) {
  const { keys } = clip;
  const curve = clipCurve(clip);
  if (!curve) return { ...keys[0].at };

  const { i, frac, spans } = locate(clip, t);
  const p = curve.getPoint((i + frac) / spans);
  return { x: p.x, y: p.y, z: p.z };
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
 * dołożyć wybór kierunku na klatce.
 */
const ANTIPODAL = 1e-6;

function shortestArc(from, to) {
  const delta = ((to - from + 540) % 360) - 180;
  return from + (Math.abs(Math.abs(delta) - 180) < ANTIPODAL ? 180 : delta);
}

/**
 * Pełna próbka toru w chwili `t`: gdzie flyer jest, dokąd zwrócony i o ile
 * przechylony.
 *
 * `pose` jest potrzebna, bo zwrot liczy się z AKTUALNEGO ułożenia postaci —
 * to jest cały sens trybu zamiast zapisanego kąta (`facing.js`).
 */
/** Cel celowania: oś tunelu na wysokości flyera albo zadany punkt. */
function aimTarget(clip, at) {
  return clip.aimAt === 'axis' ? { x: 0, y: at.y, z: 0 } : clip.aimAt;
}

/** Dokąd chciałby patrzeć tryb tej jednej klatki, w podanym miejscu toru. */
function headingFor(clip, key, at, time, pose) {
  const mode = key.facing ?? clip.facing;
  const stored = key.heading ?? 0;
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

/*
 * Kolejność `YXZ`, nie domyślna `XYZ`, i to nie jest kosmetyka.
 *
 * Reguły renderowania składały orientację jako `Ry(kurs) · Euler_XYZ(ciało)`:
 * kurs obracał wokół PIONU już ułożone ciało, z zewnątrz. Zapisany `yaw` ma
 * znaczyć dokładnie to samo — „w którą stronę flyer jest zwrócony w tunelu" —
 * a `Euler_XYZ(pitch, yaw, roll)` obraca w odwrotnej kolejności i przy pitchu
 * ±90 (czyli na brzuchu i na plecach, więc prawie zawsze) daje zupełnie inny
 * obrót. `Euler_YXZ` to jest ta sama liczba co `Ry(kurs) · Rx(pitch) · Rz(roll)`,
 * bo wszystkie pozycje mają `body.yaw = 0`. Dzięki temu wypalenie starego toru
 * w Tasku 6 może w ogóle wyjść bez zmiany wyglądu.
 */
const _bodyEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/** Kąty ciała WZGLĘDEM TUNELU jako kwaternion. Brak osi to zero, nie brak obrotu. */
function quatFromBody(body, out) {
  _bodyEuler.set(deg(body.pitch ?? 0), deg(body.yaw ?? 0), deg(body.roll ?? 0));
  return out.setFromEuler(_bodyEuler);
}

const _turnSpin = new THREE.Quaternion();
const _turnBack = new THREE.Quaternion();
const _turnUp = new THREE.Vector3(0, 1, 0);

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
 * To jest cecha dwóch POZYCJI, nie toru i nie reguły `facing`: liczy się
 * z samych pozycji, więc nie ma jak rozjechać się z miejscem na torze.
 */
function poseTurn(from, to, out) {
  const a = frontAngle(from);
  const b = frontAngle(to);
  _turnSpin.setFromAxisAngle(_turnUp, a === null || b === null ? 0 : a - b);
  quatFromBody(from.body, _turnBack).invert();
  return out.copy(_turnBack).multiply(_turnSpin).multiply(quatFromBody(to.body, _turnTo));
}
const _turnTo = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _turnPart = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const _frameQuats = new WeakMap();
const _basis = new THREE.Matrix4();
const _qFrame = new THREE.Quaternion();
const _qRef = new THREE.Quaternion();
const _carry = new THREE.Quaternion();

/**
 * Ile próbek ramy na tor. 240 daje krok 1,5 stopnia na pełnej pętli — poniżej
 * progu widoczności, a liczone raz na krzywą, nie na klatkę renderowania.
 */
const FRAME_SEGMENTS = 240;

/**
 * Rama niesiona wzdłuż toru, jako kwaterniony w próbkach.
 *
 * `heading` obraca WYŁĄCZNIE wokół pionu, więc tryb `tangent` liczył kurs
 * z rzutu kierunku lotu na płaszczyznę poziomą. Na torze pionowym taki rzut
 * zachowuje sam ZNAK ruchu w poziomie: Eagle dostawał dokładnie dwa kursy,
 * -165 i 15 stopni, i przewracał sylwetkę o 180 w punkcie zwrotnym. Carving
 * tego nie łapał, bo jest poziomy i rzut niczego tam nie gubi.
 *
 * Naturalne obejście — dołożyć obrót o kąt wznoszenia wokół osi bocznej — ma
 * osobliwość DOKŁADNIE tam, gdzie boli: przy locie pionowo w górę poziomy
 * kierunek zanika, więc oś, wokół której miałby iść obrót, nie istnieje.
 * `computeFrenetFrames` liczy ramę z CAŁEJ krzywej, nie z pochodnej w punkcie,
 * więc jest ciągła również w tych miejscach.
 */
function frameQuats(clip) {
  const curve = clipCurve(clip);
  if (!curve) return null;

  let cached = _frameQuats.get(curve);
  if (!cached) {
    const frames = curve.computeFrenetFrames(FRAME_SEGMENTS, Boolean(clip.closed));
    cached = frames.tangents.map((tangent, j) => {
      _basis.makeBasis(frames.normals[j], frames.binormals[j], tangent);
      return new THREE.Quaternion().setFromRotationMatrix(_basis);
    });
    _frameQuats.set(curve, cached);
  }
  return cached;
}

/** Obrót, który tor niósł od swojego początku do parametru `u`. */
function carryAlong(clip, u, out) {
  const quats = frameQuats(clip);
  if (!quats || quats.length < 2) return out.identity();

  const x = THREE.MathUtils.clamp(u, 0, 1) * (quats.length - 1);
  const j = Math.min(Math.floor(x), quats.length - 2);
  _qFrame.copy(quats[j]).slerp(quats[j + 1], x - j);
  return out.copy(_qFrame).multiply(_qRef.copy(quats[0]).invert());
}

/**
 * Orientacja w świecie według REGUŁ `facing` — wyłącznie dla wypalenia.
 *
 * Nic tego już nie rysuje: `sampleClip` czyta kąty z klatek. Funkcja zostaje,
 * bo stary tor z bazy (reguła, bez `body`) trzeba raz przeliczyć tą samą
 * ścieżką, którą kiedyś rysowano — inaczej wypalenie zmieniłoby jego wygląd.
 * Razem z nią żyją tylko dla wypalenia `headingFor`, `frameQuats` i `carryAlong`.
 *
 * Tryb `tangent` znaczy "leć wzdłuż toru", więc sylwetkę niesie RAMA TORU:
 * ustawiamy ją raz na początku (kurs z pozycji, jak dotąd), a dalej obraca ją
 * to, co robi krzywa. Dzięki temu pozycja zostaje pozycją — head-down na torze
 * poziomym nie jest kładziony wzdłuż lotu — a pętla pionowa obraca ciało tak,
 * jak wygląda naprawdę.
 *
 * Pozostałe tryby (`inface`, `outface`, `fixed`) są zdefiniowane przez CEL,
 * a nie przez tor, więc zostają na samym kursie wokół pionu.
 */
function orientationAt(clip, index, at, time, pose, out) {
  const key = clip.keys[index];
  _euler.set(deg(pose.body.pitch), deg(pose.body.yaw), deg(pose.body.roll));
  out.setFromEuler(_euler);

  if ((key.facing ?? clip.facing) === 'tangent') {
    const first = clip.keys[0];
    _spin.setFromAxisAngle(
      _up,
      THREE.MathUtils.degToRad(headingFor(clip, first, first.at, first.t, pose))
    );
    out.premultiply(_spin);

    const { i, frac, spans } = locate(clip, time);
    carryAlong(clip, (i + frac) / spans, _carry);
    return out.premultiply(_carry);
  }

  _spin.setFromAxisAngle(_up, THREE.MathUtils.degToRad(headingFor(clip, key, at, time, pose)));
  return out.premultiply(_spin);
}

/**
 * Wypala stary tor w kąty: reguła `facing` raz, przy wczytaniu, i już nigdy.
 *
 * Tor w starym kształcie (ma `facing`, nie ma ani jednego `body`) liczył
 * orientację przy KAŻDYM rysowaniu, z reguł i z pozycji. Tutaj liczymy ją raz,
 * dotychczasową ścieżką, i zapisujemy jako kąty — od tej chwili tor niesie swój
 * wygląd w danych, widać go w suwakach i cofa go Ctrl+Z.
 *
 * Kąty bierzemy przez ROZŁOŻENIE gotowego kwaternionu, a nie składając liczby
 * ręcznie: `orientationAt` w trybie `tangent` niesie jeszcze ramę toru, której
 * żaden wzór na kurs nie odda. Rozkład na `YXZ` to ta sama kolejność, w której
 * `quatFromBody` je z powrotem złoży — wypalenie jest więc z definicji wierne.
 *
 * Wymaga rezolwera pozycji, bo stara orientacja od pozycji ZALEŻAŁA: `inface`
 * odejmował `frontAngle`, a pochylenie brało się wprost z `body` pozycji.
 * `defineClip` pozycji nie zna i znać nie ma — woła to `src/App.jsx` przy
 * wczytaniu toru, gdzie rezolwer już jest.
 */
export function bakeOrientation(clip, poseOf) {
  // Nowy kształt przechodzi nietknięty — inaczej każde wczytanie kasowałoby
  // ręcznie ustawione kąty kursem z reguł.
  if (!clip.facing || clip.keys.some((key) => key.body)) return clip;

  const quat = new THREE.Quaternion();
  return {
    ...clip,
    keys: clip.keys.map((key, i) => {
      const pose = poseOf(clip, i);
      // Bez pozycji nie ma czego wypalić — klatka zostaje w starym kształcie.
      if (!pose) return key;
      return { ...key, body: bodyFromQuat(orientationAt(clip, i, key.at, key.t, pose, quat)) };
    }),
  };
}

const _bodyOut = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Odwrotność `quatFromBody`: kwaternion z powrotem na kąty względem tunelu.
 * Ta sama kolejność `YXZ`, więc złożenie z powrotem daje ten sam obrót.
 */
function bodyFromQuat(q) {
  _bodyOut.setFromQuaternion(q);
  return {
    pitch: THREE.MathUtils.radToDeg(_bodyOut.x),
    yaw: THREE.MathUtils.radToDeg(_bodyOut.y),
    roll: THREE.MathUtils.radToDeg(_bodyOut.z),
  };
}

/**
 * Pełna próbka toru: gdzie flyer jest, jak jest ułożony i jaką pozą.
 *
 * `poseOf(clip, index)` oddaje pozycję obowiązującą na klatce — własną albo
 * odziedziczoną z wcześniejszej (`poseIdAt`). Dzięki temu klatka 1 może być belly,
 * a klatka 2 back. Gdy rezolwer nie ma czego zwrócić, próbka NIE sięga już po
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
 * Gdy obie klatki mają TĘ SAMĄ pozycję — czyli prawie zawsze — składamy wprost
 * z wygładzonego zwrotu, bo wtedy slerp i tak dałby to samo, a kąt zostaje
 * czytelną liczbą.
 */
export function sampleClip(clip, t, pose = null, { poseOf = null } = {}) {
  const { keys } = clip;
  const { i, frac, time } = locate(clip, t);
  const key = keys[i];
  const at = positionAt(clip, t);

  const lastOpen = !clip.closed && i >= keys.length - 1;
  const iNext = lastOpen || keys.length < 2 ? i : (i + 1) % keys.length;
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
     * Orientacja to WYŁĄCZNIE dana toru: kąty względem tunelu, idące wprost do
     * Eulera — bez kursu liczonego z reguł i bez ramy toru. Reguły `facing`
     * żyją już tylko jako wejście do wypalenia starego toru (`bakeOrientation`),
     * a nie przy rysowaniu. To one dawały skok 178,9° na styku dwóch trybów.
     *
     * Brakujące osie uzupełnia pozycja klatki: `bodyAt` oddaje to, co niesie
     * tor, także niekompletne (Turn wpisuje sam `yaw`), a klatka przed
     * pierwszym punktem zmiany bierze całe ułożenie z pozycji — tak jak
     * `poseOf` bierze pozycję z panelu dla gołego toru.
     *
     * Przęsło rozkładamy LINIOWO po parametrze, bez wygładzania krańców:
     * równomiernie rozłożone 360 stopni na okrążeniu ma się kręcić równo,
     * a wygładzanie na każdej klatce zamieniłoby to w szarpanie co przęsło.
     *
     * Belly i back bywają dokładnie 180 stopni od siebie, gdzie kierunek
     * `slerp` rozstrzyga znak iloczynu skalarnego. Kiedyś to zawracało postać
     * w pół beczki, bo oba końce zależały od miejsca na torze i iloczyn
     * przechodził przez zero W ŚRODKU przęsła. Tu końce są stałe na całym
     * przęśle, więc wybór jest jeden i nie ma czego przełączać.
     */
    const bodyA = { ...poseA.body, ...bodyAt(clip, i) };
    const bodyB = { ...(poseB ?? poseA).body, ...bodyAt(clip, iNext) };
    quatFromBody(bodyA, orientation);
    quatFromBody(bodyB, _qb);
    heading = bodyA.yaw + (shortestArc(bodyA.yaw, bodyB.yaw) - bodyA.yaw) * frac;

    if (poseB && poseA !== poseB) {
      /*
       * Przęsło, na którym zmienia się pozycja, niesie DWA obroty naraz:
       * przejazd kawałka toru i przejście pozycji. Slerp wprost między końcami
       * bierze najkrótszą drogę dla ich SUMY — a przy belly-back na ćwiartce
       * okręgu ta droga unosi oś ciała o 46 stopni zamiast iść beczką.
       *
       * Rozdzielamy je: tor jedzie z orientacją pozycji `A` (koniec przęsła
       * cofnięty o przejście pozycji), a przejście pozycji nakładamy osobno,
       * wygładzone — stawy i obrót mają ruszyć i stanąć łagodnie. Na obu
       * końcach wychodzą dokładnie zapisane kąty.
       */
      blend = frac * frac * (3 - 2 * frac);
      poseTurn(poseA, poseB, _turn);
      _qb.multiply(_turnPart.copy(_turn).invert());
      orientation.slerp(_qb, frac).multiply(_turnPart.identity().slerp(_turn, blend));
      blended = blendPoses(poseA, poseB, blend);
    } else {
      orientation.slerp(_qb, frac);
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
    key: i,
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

export function moveKey(clip, index, at, limit = FLIGHT_LIMIT, pose = null) {
  const outward = outwardAngle(clip, index, at, pose);
  const keys = clip.keys.map((k, i) =>
    i === index ? { ...k, at: clampToChamber(at, limit, outward) } : k
  );
  return { ...clip, keys };
}

/**
 * Dokłada klatkę na końcu, w odstępie średniego przęsła, w tym samym miejscu
 * co ostatnia. W tym samym miejscu celowo: nowa klatka ma być widoczna jako
 * uchwyt do przeciągnięcia, a nie zgadywać, dokąd chcesz lecieć.
 */
export function appendKey(clip) {
  const last = clip.keys[clip.keys.length - 1];
  /*
   * Nowa klatka NIE kopiuje `poseId` ani `tune` — dziedziczy je przez `poseIdAt`.
   * Kopiowanie robiło z punktu zmiany N powtórzeń, a wtedy późniejsza zmiana
   * pozycji na klatce 5 nie ruszała już klatek 6+, choć użytkownik właśnie tego
   * oczekuje: pozycja obowiązuje od klatki w przód.
   */
  const { poseId: _pose, tune: _tune, ...rest } = last;
  return {
    ...clip,
    keys: [...clip.keys, { ...rest, t: last.t + meanSpan(clip.keys), at: { ...last.at } }],
  };
}

/**
 * Wstawia klatki wzorca za wskazaną klatką toru.
 *
 * Kotwicą jest DOWOLNA klatka, nie tylko ostatnia: Eagle wpięty w środek toru
 * "do przodu i do tyłu" ma z tego miejsca wyprowadzić pętlę w górę i wrócić,
 * a tor ma lecieć dalej.
 *
 * Pierwsza klatka wzorca ZNIKA — pokrywa się z kotwicą, a dwie klatki w tym
 * samym punkcie znaczyłyby zerowy odstęp czasu, czego `defineClip` nie przyjmie.
 * Kotwica JEST wejściem we wzorzec.
 *
 * Wstawione klatki nie niosą `poseId` ani `tune`, więc dziedziczą sylwetkę
 * z kotwicy (`poseIdAt`) — wzorzec zmienia kurs, nie ułożenie ciała.
 *
 * Tryb zwrotu wzorca schodzi na jego klatki: to `facing: inface` czyni z okręgu
 * carving, więc odcinek musi go nieść sam, skoro tor dookoła niego ma własny.
 * `closed` wzorca przepada — pętlę ma tor, nie jego fragment.
 *
 * Rozmiar: generator dobiera go do komory, zakładając środek na osi tunelu.
 * Przesunięty na kotwicę wyszedłby za szybę, więc wzorzec jest ZMNIEJSZANY
 * względem kotwicy tak, żeby zmieścił się w całości. Lepiej mniejszy carving
 * niż carving przycięty do ściany, bo przycięty przestaje być okręgiem.
 */
export function insertPattern(clip, index, made, limit = FLIGHT_LIMIT) {
  const anchor = clip.keys[index];
  if (!anchor || made.keys.length < 2) return clip;

  const origin = made.keys[0].at;
  const rel = made.keys.map((k) => ({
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
      const inside = clampToChamber(at, limit);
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
   * RAZ na wstawienie, nie na klatkę, a równanie trzeba by napisać osobno dla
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

  const t0 = made.keys[0].t;
  const span = made.keys[made.keys.length - 1].t - t0;
  const facing = made.facing;
  const inserted = made.keys.slice(1).map((k, i) => {
    const mode = k.facing ?? facing;
    return {
      t: anchor.t + (k.t - t0),
      at: place(rel[i + 1], scale),
      ...(mode ? { facing: mode } : {}),
    };
  });

  return {
    ...clip,
    keys: [
      ...clip.keys.slice(0, index + 1),
      ...inserted,
      ...clip.keys.slice(index + 1).map((k) => ({ ...k, t: k.t + span })),
    ],
  };
}

/** Usuwa klatkę. Ostatniej nie da się usunąć — flyer musi gdzieś być. */
export function removeKey(clip, index) {
  if (clip.keys.length < 2) return clip;
  const keys = clip.keys.filter((_, i) => i !== index);
  // Pętla poniżej trzech klatek przestaje być pętlą.
  return { ...clip, closed: clip.closed && keys.length >= 3, keys };
}

/**
 * Zwrot (regułę) na wybranych klatkach; `null` oddaje je trybowi klipu.
 *
 * Reguła nie jest już rysowana — żyje wyłącznie jako wejście do wypalenia
 * starego toru. Zostaje, bo weryfikator buduje nią tory w starym kształcie.
 */
export function setKeyFacing(clip, indices, facing) {
  const chosen = new Set(indices);
  const keys = clip.keys.map((k, i) => {
    if (!chosen.has(i)) return k;
    const { facing: _drop, ...rest } = k;
    return facing ? { ...rest, facing } : rest;
  });
  return { ...clip, keys };
}

/**
 * Jedna oś orientacji na klatce. Wartość obowiązuje od tej klatki w przód —
 * tak jak `poseId` — więc klatki bez własnych kątów dziedziczą ją dalej.
 */
export function setKeyBody(clip, index, axis, value) {
  const keys = clip.keys.map((k, i) => (i === index ? { ...k, body: { ...k.body, [axis]: value } } : k));
  return { ...clip, keys };
}

/** Pozycja przypisana do klatki; `null` oddaje ją pozycji wybranej w panelu. */
/**
 * Strojenie przypisane do JEDNEJ klatki.
 *
 * Bez tego "łokcie wyżej" dotyczyło całej nazwanej pozycji, więc dwie klatki
 * tą samą pozycją były dosłownie tym samym obiektem — nie było czego mieszać.
 * `tune` ma kształt nadpisań z `tunable.js`, więc `applyOverrides` je zjada bez
 * tłumaczenia, a `blendPoses` przeprowadza kąty od klatki do klatki.
 *
 * Puste strojenie zdejmuje pole, żeby zapis nie puchł od pustych obiektów.
 */
export function setKeyTune(clip, index, tune) {
  return {
    ...clip,
    keys: clip.keys.map((k, i) => {
      if (i !== index) return k;
      const { tune: _drop, ...rest } = k;
      return tune && Object.keys(tune).length ? { ...rest, tune } : rest;
    }),
  };
}

/**
 * Zdejmuje skasowaną pozycję ze wszystkich klatek, razem z ich strojeniem.
 *
 * Osierocone `poseId` wygląda niewinnie: `poseOf` nie znajduje pozycji, klatka
 * po cichu wraca do sylwetki zastępczej, ale lista klatek nadal pokazuje kropkę
 * i stare id w tooltipie. Gorzej, że identyfikatory powstają z nazwy
 * (`custom-<slug>`), więc zapisanie NOWEJ pozycji pod tą samą nazwą wskrzesza
 * strojenie zbudowane dla zupełnie innej sylwetki.
 */
export function clearPoseFromClip(clip, poseId) {
  return clip.keys.some((k) => k.poseId === poseId)
    ? clip.keys.reduce((acc, k, i) => (k.poseId === poseId ? setKeyPose(acc, i, null) : acc), clip)
    : clip;
}

/**
 * Ułożenie ciała na klatce, razem z domknięciem braku pozycji.
 *
 * `tune` to nadpisania liczone względem konkretnej pozycji, więc klatka bez
 * przypisanej nie ma czego nadpisywać. Zamiast wyszarzać suwaki i kazać
 * najpierw kliknąć "Przypisz", klatka dostaje pozycję z panelu — tę, którą
 * użytkownik i tak w tej chwili widzi na modelu. Skutek jest widoczny od razu:
 * kropka przy numerze klatki i linia "Pozycja klatki".
 */
export function tuneKey(clip, index, poseId, tune) {
  // Przypinamy tylko wtedy, gdy na tej klatce nie obowiązuje ŻADNA pozycja — także
  // odziedziczona. Klatka dziedzicząca dostaje samo `tune`, a `poseIdAt` skleja je
  // z pozycją z góry: nowy odcinek strojenia na tym samym ciele, bez nadmiarowego
  // punktu zmiany w danych.
  const withPose = poseIdAt(clip, index) ? clip : setKeyPose(clip, index, poseId);
  return setKeyTune(withPose, index, tune);
}

/**
 * Pozycja i strojenie zaznaczonej klatki lądują na pozostałych klatkach.
 *
 * Stąd bierze się "ułóż ciało raz, na gotowym kursie": tor jest już wyznaczony,
 * a sylwetka rozchodzi się po nim jednym kliknięciem. `from` ogranicza zasięg
 * do klatek od tego numeru w górę — bo klatka bez strojenia znaczy "tu ciało
 * wygląda jak poza bazowa", więc "od czwartej ręce przy ciele" to inaczej
 * dwadzieścia osobnych ustawień.
 *
 * Kasuje przypisania pozycji na klatkach w zasięgu, więc przejście belly-back
 * trzeba potem ustawić od nowa — dlatego idzie przez historię i cofa się Ctrl+Z.
 */
export function applyKeyToAll(clip, index, { from = 0 } = {}) {
  const source = clip.keys[index];
  if (!source) return clip;

  /*
   * Źródłem jest pozycja OBOWIĄZUJĄCA na klatce, nie tylko wpisana w nią wprost.
   * Klatka dziedzicząca nie ma własnego `poseId`, a rozprowadzenie jej sylwetki
   * ma znaczyć "reszta toru wygląda jak tutaj" — nie "zdejmij pozycję ze
   * wszystkiego", co robiła poprzednia wersja czytająca `source.poseId` na wprost.
   */
  const effective = poseIdAt(clip, index);

  return {
    ...clip,
    keys: clip.keys.map((k, i) => {
      if (i < from) return k;
      const { tune: _t, poseId: _p, ...rest } = k;
      /*
       * Strojenie idzie WSPÓLNĄ referencją, nie kopią. Klatki są niezmienne
       * (`setKeyTune` podmienia obiekt, nigdy go nie grzebie), więc dzielenie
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
 * Pozycja obowiązująca na klatce — własna albo odziedziczona z poprzedniej.
 *
 * `poseId` znaczy "OD tej klatki w przód", więc w danych zostają wyłącznie punkty
 * zmiany, a nie N kopii tego samego identyfikatora. Brak pozycji na pierwszej klatce
 * to brak pozycji w ogóle (goły tor w edytorze), a NIE zaproszenie do sięgnięcia po
 * cokolwiek stoi w panelu — po tamtym fallbacku ten sam zapisany tor renderował się
 * inaczej u autora i u kursanta.
 *
 * Dziedziczy PARA (poseId, tune), nie samo `poseId`: sylwetka bez strojenia skakałaby
 * na granicy odcinka. Klatka niosąca samo `tune` otwiera nowy odcinek na odziedziczonej
 * pozycji — stąd "sumowanie" strojeń wzdłuż toru.
 */
export function poseIdAt(clip, index) {
  let tune = null;
  for (let i = Math.min(index, clip.keys.length - 1); i >= 0; i -= 1) {
    const k = clip.keys[i];
    if (tune === null && k.tune) tune = k.tune;
    if (k.poseId) return { poseId: k.poseId, tune };
  }
  return null;
}

export function setKeyPose(clip, index, poseId) {
  const keys = clip.keys.map((k, i) => {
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
  return { ...clip, keys };
}

/**
 * Pozycja kładziona na klatkę RAZEM z orientacją, która trzyma głowę tam, gdzie była.
 *
 * Orientacja jest daną toru, więc sama podmiana pozycji zmieniałaby wyłącznie
 * stawy: back położony na torze belly leżałby twarzą w dół. Tu przejście
 * pozycji (`poseTurn`, czyli beczka przy belly-back) wpisujemy w kąty — raz,
 * w chwili kliknięcia, tak jak robią to przyciski rozkładu.
 *
 * Obracamy KAŻDĄ klatkę, która tę pozycję dziedziczy (do następnego punktu
 * zmiany pozycji) i ma własne kąty — inaczej na carvingu, gdzie kąty ma każda
 * klatka, back obowiązywałby od tej klatki, a obrót tylko na niej jednej.
 *
 * Pierwsza klatka ZA zasięgiem, jeśli dziedziczyła kąty, dostaje je wpisane
 * wprost — sprzed zmiany. Bez tego odziedziczyłaby już obrócone i zmiana na
 * jednej klatce ruszałaby sylwetkę dalej, niż sięga sama pozycja.
 */
export function setKeyPoseTurned(clip, index, poseId, poseOf) {
  const next = setKeyPose(clip, index, poseId);
  const from = poseOf(clip, index);
  const to = poseOf(next, index);
  if (!from || !to || from === to) return next;

  let end = index + 1;
  while (end < clip.keys.length && !clip.keys[end].poseId) end += 1;

  const turn = poseTurn(from, to, new THREE.Quaternion());
  const q = new THREE.Quaternion();
  const turned = (i) => bodyFromQuat(quatFromBody({ ...from.body, ...bodyAt(clip, i) }, q).multiply(turn));

  const keys = next.keys.map((k, i) => {
    if (i === end && !k.body) return { ...k, body: { ...poseOf(clip, i)?.body, ...bodyAt(clip, i) } };
    if (i < index || i >= end) return k;
    if (i !== index && !k.body) return k;
    return { ...k, body: turned(i) };
  });
  return { ...next, keys };
}

/** Pętla wymaga trzech klatek — bez nich przełącznik nic nie robi. */
export const setClosed = (clip, closed) =>
  closed && clip.keys.length < 3 ? clip : { ...clip, closed };

/**
 * Tor jako czysty obiekt do zapisu. Krzywa, próbki i cache'e są POCHODNE —
 * liczą się z `keys` przy każdym wczytaniu, więc do bazy nie jadą.
 */
export function clipToJSON(clip) {
  return {
    id: clip.id,
    label: clip.label,
    closed: clip.closed,
    facing: clip.facing,
    aimAt: clip.aimAt,
    keys: clip.keys.map((k) => ({
      ...k,
      at: { ...k.at },
      // `at` był kopiowany, a `tune` szedł referencją — zapisany tor dzieliłby
      // wtedy strojenie z żywym klipem. Kopiujemy konsekwentnie.
      ...(k.tune ? { tune: structuredClone(k.tune) } : {}),
    })),
  };
}
