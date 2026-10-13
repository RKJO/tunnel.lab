import { definePose } from '../schema.js';

/**
 * Neutral Door — swobodne, wyprostowane stanie obok tunelu.
 *
 * Poza kategorii lotu (belly/back/sit/head-down) — to punkt startowy PRZED
 * lotem, nie orientacja w locie. `body.pitch: 0` to ten sam surowy obrót co
 * "sit" (patrz schema.js), ale bez pracy stawów lotu.
 *
 * Ułożona 2026-10-13 od zera według opisu postawy stojącej z literatury i
 * oceniona na zrzutach z przodu i z boku na czterech awatarach — nie wyciągana
 * już z animacji „idle" X Bota (tamta wersja stała okrakiem, z tułowiem
 * odchylonym w tył i ugiętymi kolanami).
 *
 * Co znaczą zera: rig celuje kości tułowia i nóg w pion, a głowa i stopa
 * zachowują ułożenie z modelu — krzywizny kręgosłupa (lordoza ~50°, kifoza
 * ~36°) i rozstaw palców stóp (4–12° na stopę, zależnie od awatara) siedzą
 * więc w siatce, nie w kątach. Kąty poniżej to tylko to, czego siatka nie ma.
 *
 * Linia pionu (Kendall): ucho — bark — biodro — tuż przed osią kolana —
 * tuż przed kostką. To wzorzec umowny, nie norma zdrowia (przegląd Barra-López
 * 2024: „the standard posture is a myth") — tu służy jako czytelny punkt zero.
 */
export const doorNeutral = definePose({
  id: 'door-neutral',
  name: 'Neutral Door',
  orientation: 'door',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Miednica i dół pleców na zerze: tułów pionowo nad biodrami.
    pelvis: { tilt: 0, roll: 0, turn: 0 },
    spineLower: { arch: 0, sideBend: 0, twist: 0 },
    spineMid: { arch: 0, sideBend: 0, twist: 0 },
    // Lekko uniesiona klatka i głowa: modele mają głowę wysuniętą ~8 cm przed
    // bark i kask opuszczony — po tej poprawce ucho wraca nad bark, a wzrok
    // na wprost (głowa „w poziomie frankfurckim").
    spineUpper: { arch: 3, sideBend: 0, twist: 0 },
    head: { pitch: 7, tilt: 0, turn: 0 },
    // Siatka jest wyrzeźbiona w T-pozie, czyli z obojczykami uniesionymi jak
    // przy rękach w bok. Opuszczone ręce = obojczyki w dół, inaczej barki
    // wychodzą kanciaste.
    clavicle: { lift: -12, forward: 0 },
    // Ręka 20° od tułowia: przy 10° sylwetka z przodu była „ściśnięta
    // ramionami, na baczność" (właściciel 2026-10-13) — w kombinezonie ręce
    // nie wiszą przy samym ciele. Skręt do wewnątrz: łopatka w spoczynku jest
    // obrócona ~30° do przodu, więc dół łokciowy patrzy w przód-do środka,
    // a dłoń na udo.
    shoulder: { twist: -20, abduct: 20, forward: 0 },
    // Rozluźniony łokieć nie jest wyprostowany do końca.
    elbow: { bend: 8 },
    // Stopy trochę szerzej niż biodra (~32 cm między kostkami; przy nogach
    // w pionie, 23 cm, całość wyglądała wąsko), bez dodatkowego skrętu.
    // Cała noga pochylona ~3° w przód od kostki: biodro wypada ~5 cm przed
    // kostką (Di Giulio 2019: 47–58 mm), ciężar na śródstopiu. Kolano miękkie,
    // nie zablokowane; kostka zgięta tyle, żeby stopa leżała płasko
    // (point = −(extend + bend), roll = −spread).
    hip: { extend: 2, spread: 3, rotate: 0 },
    knee: { bend: 2 },
    ankle: { point: -4, roll: -3 },
  },

  cues: [
    'Stopy trochę szerzej niż biodra, palce lekko na zewnątrz, ciężar na śródstopiu.',
    'Kolana miękkie, nie zablokowane.',
    'Klatka lekko uniesiona, barki luźno w dół, ręce swobodnie, odsunięte od tułowia.',
    'Głowa nad barkami, wzrok prosto w tunel.',
  ],
});
