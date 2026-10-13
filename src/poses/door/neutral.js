import { definePose } from '../schema.js';

/**
 * Neutral Door — swobodne, wyprostowane stanie obok tunelu.
 *
 * Poza kategorii lotu (belly/back/sit/head-down) — to punkt startowy PRZED
 * lotem, nie orientacja w locie. `body.pitch: 0` to ten sam surowy obrót co
 * "sit" (patrz schema.js), ale bez pracy stawów lotu.
 *
 * Ułożona 2026-10-13 i oceniona na zrzutach z przodu i z boku na czterech
 * awatarach. Decyzja właściciela z tego dnia: Z BOKU postawa według literatury
 * (pion: głowa, bark, biodro; poprzednia wersja z animacji „idle" X Bota miała
 * tułów odchylony w tył i ugięte kolana), a Z PRZODU zostaje wygląd tamtej
 * wersji — stopy szeroko, palce na zewnątrz, ręce odstawione. Węższe warianty
 * (ręce 10–20°, stopy 23–37 cm) odrzucił: „ściśnięte ramionami, na baczność".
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
    // Odstęp i skręt ręki jak w poprzedniej wersji (przód zostaje, patrz
    // nagłówek). Skręt do wewnątrz zgadza się z anatomią: łopatka w spoczynku
    // jest obrócona ~30° do przodu, więc dół łokciowy patrzy w przód-do środka,
    // a dłoń na udo.
    shoulder: { twist: -31, abduct: 22, forward: 0 },
    // Rozluźniony łokieć nie jest wyprostowany do końca.
    elbow: { bend: 8 },
    // Rozstaw i skręt nóg jak w poprzedniej wersji: ~48 cm między kostkami,
    // palce 14–22° na zewnątrz (10° stąd plus 4–12° z modelu) — szerzej niż
    // swobodne stanie z badań (17 cm, 7°), to wybór wyglądu.
    // Z boku cała noga pochylona ~3° w przód od kostki: biodro wypada ~5 cm
    // przed kostką (Di Giulio 2019: 47–58 mm), ciężar na śródstopiu. Kolano
    // miękkie, nie zablokowane; kostka zgięta tyle, żeby stopa leżała płasko
    // (point = −(extend + bend), roll = −spread; poprzednia wersja miała
    // roll 1, czyli podeszwy przechylone o 9°).
    hip: { extend: 2, spread: 8, rotate: 10 },
    knee: { bend: 2 },
    ankle: { point: -4, roll: -8 },
  },

  cues: [
    'Stopy szeroko, trochę szerzej niż barki, palce na zewnątrz, ciężar na śródstopiu.',
    'Kolana miękkie, nie zablokowane.',
    'Klatka lekko uniesiona, barki luźno w dół, ręce swobodnie, odsunięte od tułowia.',
    'Głowa nad barkami, wzrok prosto w tunel.',
  ],
});
