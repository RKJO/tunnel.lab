import { SEG } from '../scene/segments.js';

/**
 * Definicja stawów — jedno źródło prawdy o tym, co ma ciało i jak się rusza.
 *
 * Wcześniej ta wiedza była w czterech miejscach naraz (rig.js, FlyerProxy.jsx,
 * retarget.js, tunable.js), każde z własną kopią kolejności obrotów. Dodanie
 * nadgarstka znaczyło cztery zgodne zmiany albo cichy rozjazd.
 *
 * ## Układ odniesienia
 *
 * Postać stoi, +X w LEWO postaci, +Y w górę, +Z do przodu (tam patrzy).
 * Orientacja względem osi tunelu to osobne pole `body.pitch` w rekordzie pozy —
 * patrz schema.js.
 *
 * ## Dlaczego staw ma trzy kąty, a nie dwa
 *
 * Dwa kąty opisują kierunek, w którym celuje kończyna. Kierunek to 2 z 3 stopni
 * swobody — brakuje skrętu wokół własnej osi. Przy dwóch kątach ten trzeci
 * stopień musiał być wyrażany przez pozostałe dwa, przez co suwak tracił
 * dźwignię w niektórych ustawieniach: "Ramiona w przód" przy rozłożonych
 * ramionach (abduct 88 st.) przesuwał ramię o 4 st. na całym swoim zakresie,
 * a przy 90 st. o 0 st.
 *
 * Przy trzech kątach każda orientacja jest osiągalna i zawsze co najmniej jeden
 * suwak ma pełną dźwignię. To jest zwykły zapis Eulera — z definicji ma
 * konfiguracje, w których dwa kąty robią to samo (gimbal). Nie da się tego
 * usunąć, da się wybrać kolejność tak, żeby wypadało to poza pozycjami lotu,
 * i to robi tabela niżej. Kontrolę pilnuje test dźwigni w verify-poses.mjs.
 *
 * ## Kolejność obrotów
 *
 * `rot` jest listą [nazwa kąta, oś, znak] od NAJBARDZIEJ WEWNĘTRZNEGO. Wynik to
 * q = R_ostatni · ... · R_pierwszy, czyli pierwszy z listy działa na kończynę
 * jako pierwszy, a ostatni obraca już obrócone.
 *
 * Stąd bierze się naprawa ramienia: `abduct` rozkłada ramię w bok, a `forward`
 * jest PO nim i obraca rozłożone ramię wokół pionu — czyli robi dokładnie to,
 * co mówi etykieta, niezależnie od tego jak szeroko ramiona są rozłożone.
 */

/** Znaki dobrane tak, żeby dodatnia wartość znaczyła to, co mówi etykieta. */
export const JOINT_GROUPS = {
  pelvis: {
    label: 'Miednica',
    /*
     * Kąty LOKALNE miednicy (2026-10-26, plan „nowe sterowanie ciałem”): trzy osie, które ruszają miednicę
     * RAZEM Z NOGAMI, a tułów zostaje w miejscu — kręgosłup wisi na układzie miednicy bez tych kątów
     * (`frame: 'pelvisBase'` przy `spineA`, liczone w `poseRig`). To uogólnienie podwinięcia („ogon pod
     * siebie", właściciel 2026-10-12) na przód–tył, unoszenie biodra i skręt — razem dają „hula hop”.
     *
     * Siedzą najgłębiej w składaniu i domyślnie są zerem, więc `tilt`/`roll`/`turn` znaczą to samo co dotąd,
     * a stare Pozycje dają identyczne obroty (test: src/scene/rig.test.mjs).
     */
    local: ['tuck', 'hike', 'spin'],
    rot: [
      ['tuck', 'x', -1],
      ['hike', 'z', -1],
      ['spin', 'y', 1],
      // Pozostałe trzy obracają całą sylwetkę — to samo co „Ciało", drugim zapisem. Zostają dla
      // zgodności zapisu; w strojeniu ich nie ma (patrz tunable.js).
      ['tilt', 'x', 1],
      ['roll', 'z', -1],
      ['turn', 'y', 1],
    ],
  },

  /*
   * Trzy NIEZALEŻNE kręgi (patrz JOINT_TREE: spineA/B/C), nie jedna wspólna
   * grupa rozkładana wagą — każdy ma własny suwak. Właściciel poprosił o to
   * wprost: dolny odcinek (przy miednicy) daje efekt przodo-/tyłopochylenia
   * miednicy BEZ obracania całego ciała (miednica jest korzeniem rigu, patrz
   * komentarz przy `pelvis` wyżej — jej własny obrót i tak byłby tym samym,
   * co „Ciało"), a górny odcinek daje niezależne wypięcie klatki piersiowej.
   * Wcześniej to był jeden kąt `spine.arch` rozkładany po kręgach wagą
   * 0.4/0.35/0.25 — historyczne dane (baza + zapisane pozycje) zmigrowane tą
   * samą proporcją, patrz server/library/migrations/0004_split_spine_segments.py.
   */
  spineLower: {
    label: 'Kręgosłup — dół (miednica)',
    rot: [
      ['arch', 'x', -1],
      ['sideBend', 'z', -1],
      ['twist', 'y', 1],
    ],
  },
  spineMid: {
    label: 'Kręgosłup — środek',
    rot: [
      ['arch', 'x', -1],
      ['sideBend', 'z', -1],
      ['twist', 'y', 1],
    ],
  },
  spineUpper: {
    label: 'Kręgosłup — góra (waypoint)',
    rot: [
      ['arch', 'x', -1],
      ['sideBend', 'z', -1],
      ['twist', 'y', 1],
    ],
  },

  // Też rozkładana — na szyję i głowę po połowie. Sam obrót głowy przy
  // sztywnej szyi wygląda jak usterka.
  head: {
    label: 'Głowa',
    rot: [
      ['pitch', 'x', -1],
      ['tilt', 'z', -1],
      ['turn', 'y', 1],
    ],
  },

  clavicle: {
    label: 'Bark',
    mirror: true,
    rot: [
      ['lift', 'z', 1],
      ['forward', 'y', -1],
    ],
  },

  shoulder: {
    label: 'Ramię',
    mirror: true,
    rot: [
      ['twist', 'y', 1],
      ['abduct', 'z', 1],
      ['forward', 'y', -1],
    ],
  },

  elbow: { label: 'Łokieć', mirror: true, rot: [['bend', 'x', -1]] },

  wrist: {
    label: 'Nadgarstek',
    mirror: true,
    // Dłoń w spoczynku nie leży w osiach przedramienia, a osie przedramienia
    // dodatkowo jadą ze skrętem ramienia (w belly to 80 st.). Bez tego
    // przesunięcia "0" wypadało w ułożeniu, którego nikt nie nazwałby
    // neutralnym, a suwak "na boki" ruszał dłonią góra-dół.
    //
    // `neutral` jest nakładane PRZED kątami, więc robi dwie rzeczy naraz:
    // ustawia zero tam, gdzie jest naturalne ułożenie dłoni, i przenosi osie
    // obrotu do układu dłoni — dzięki czemu "góra-dół" zostaje zgięciem
    // niezależnie od tego, jak obrócone jest ramię.
    neutral: [['z', -50]],
    // Zgięcie idzie po osi Z, a odchylenie po X — odwrotnie niż w reszcie
    // ciała. Nie jest to pomyłka: dłoń jest osadzona na przedramieniu obrócona,
    // więc oś, wokół której realnie się zgina, to ta trzecia. Nazwy opisują to,
    // co widać na modelu, a nie literę osi.
    //
    // Czwarta liczba to przesunięcie ZERA samego suwaka. Zgięcia nie da się
    // dołożyć do `neutral`, mimo że idzie po tej samej osi: `neutral` obraca
    // układ, w którym liczą się pozostałe dwa kąty, więc przesunięcie tamtędy
    // przekręciłoby "na boki" i "skręt" o te 40 st. Przesunięcie zera siedzi
    // najgłębiej i nie rusza niczego poza własnym suwakiem.
    rot: [
      ['bend', 'z', 1, -40],
      ['deviate', 'x', -1],
      ['twist', 'y', 1],
    ],
  },

  hip: {
    label: 'Biodro',
    mirror: true,
    rot: [
      ['extend', 'x', 1],
      ['spread', 'z', 1],
      ['rotate', 'y', 1],
    ],
  },

  knee: { label: 'Kolano', mirror: true, rot: [['bend', 'x', 1]] },

  ankle: {
    label: 'Kostka',
    mirror: true,
    rot: [
      ['point', 'x', 1],
      ['roll', 'z', 1],
    ],
  },
};

/**
 * Drzewo stawów. `sided` rozwija się na `_left` i `_right`; jeśli rodzic też
 * jest `sided`, wiąże się ze stroną dziecka.
 *
 * `weight` pozwala kilku stawom czytać tę samą grupę kątów w ułamkach —
 * głowa (szyja + głowa po połowie) z tego korzysta. Kręgosłup od niedawna
 * NIE — trzy kręgi mają teraz własne, niezależne grupy (patrz JOINT_GROUPS
 * wyżej: spineLower/spineMid/spineUpper), żaden `weight`.
 *
 * `offset` to pozycja stawu względem rodzica, w metrach, dla postaci 1,8 m.
 * Dla stawów `sided` X jest mnożony przez stronę.
 */
const JOINT_TREE = [
  { name: 'pelvis', parent: null, group: 'pelvis', offset: [0, 0, 0] },

  // `frame`: obrót liczony w układzie miednicy BEZ podwinięcia (patrz `pelvis.tuck` wyżej).
  { name: 'spineA', parent: 'pelvis', group: 'spineLower', offset: [0, 0, 0], frame: 'pelvisBase' },
  { name: 'spineB', parent: 'spineA', group: 'spineMid', offset: [0, SEG.spineSeg, 0] },
  { name: 'spineC', parent: 'spineB', group: 'spineUpper', offset: [0, SEG.spineSeg, 0] },

  { name: 'neck', parent: 'spineC', group: 'head', weight: 0.5, offset: [0, SEG.spineSeg, 0] },
  { name: 'head', parent: 'neck', group: 'head', weight: 0.5, offset: [0, SEG.neck, 0] },

  { name: 'clavicle', parent: 'spineC', group: 'clavicle', sided: true,
    offset: [SEG.clavicleX, SEG.clavicleY, 0] },
  { name: 'shoulder', parent: 'clavicle', group: 'shoulder', sided: true,
    offset: [SEG.shoulderSpan - SEG.clavicleX, 0, 0] },
  { name: 'elbow', parent: 'shoulder', group: 'elbow', sided: true, offset: [0, -SEG.upperArm, 0] },
  { name: 'wrist', parent: 'elbow', group: 'wrist', sided: true, offset: [0, -SEG.forearm, 0] },

  // Staw miednicowo-udowy siedzi NIŻEJ niż pelvis (zmierzone na modelu), nie
  // na tej samej wysokości — stąd hipDrop, osobno od czysto poziomego hipSpan.
  { name: 'hip', parent: 'pelvis', group: 'hip', sided: true, offset: [SEG.hipSpan, -SEG.hipDrop, 0] },
  { name: 'knee', parent: 'hip', group: 'knee', sided: true, offset: [0, -SEG.thigh, 0] },
  { name: 'ankle', parent: 'knee', group: 'ankle', sided: true, offset: [0, -SEG.shin, 0] },
];

/**
 * Końcówki bez własnych obrotów. Potrzebne tylko po to, żeby dało się zmierzyć,
 * gdzie jest dłoń, stopa i w którą stronę patrzy postać.
 */
const TIPS = [
  { name: 'hand', parent: 'wrist', sided: true, offset: [0, -SEG.hand, 0] },
  { name: 'foot', parent: 'ankle', sided: true, offset: [0, -SEG.ankleDrop, SEG.foot * 0.5] },
  { name: 'headTop', parent: 'head', offset: [0, SEG.headRadius * 2, 0] },
  // Metr przed głową — po obrotach daje kierunek wzroku. Bez składowej Y,
  // inaczej sam doczep zadziera wzrok o 6 st. i asercje mierzą nie to co trzeba.
  { name: 'gaze', parent: 'head', offset: [0, 0, 1] },
];

/** Rozwinięte drzewo: stawy `sided` jako dwa wpisy ze stroną i znakiem X. */
export const JOINTS = expand(JOINT_TREE);
export const JOINT_TIPS = expand(TIPS);

function expand(nodes) {
  const out = [];
  for (const node of nodes) {
    if (!node.sided) {
      out.push({ ...node, side: null, sign: 1 });
      continue;
    }
    for (const [side, sign] of [['left', 1], ['right', -1]]) {
      out.push({
        ...node,
        name: `${node.name}_${side}`,
        parent: sidedParent(node.parent, side),
        side,
        sign,
      });
    }
  }
  return out;
}

/** Rodzic stawu parzystego jest po tej samej stronie — o ile sam jest parzysty. */
function sidedParent(parent, side) {
  const p = JOINT_TREE.find((n) => n.name === parent);
  return p?.sided ? `${parent}_${side}` : parent;
}

/** Domyślne kąty: postawa stojąca na baczność. Wszystko zerowe. */
export const DEFAULT_JOINTS = Object.fromEntries(
  Object.entries(JOINT_GROUPS).map(([group, def]) => [
    group,
    Object.fromEntries(def.rot.map(([angle]) => [angle, 0])),
  ])
);

/** Czy grupa kątów dotyczy kończyny parzystej (ma osobno lewą i prawą). */
export const isSided = (group) => Boolean(JOINT_GROUPS[group]?.mirror);
