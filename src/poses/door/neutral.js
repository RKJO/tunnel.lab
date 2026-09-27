import { definePose } from '../schema.js';

/**
 * Neutral Door — stanie na baczność obok tunelu.
 *
 * Poza kategorii lotu (belly/back/sit/head-down) — to punkt startowy PRZED
 * lotem, nie orientacja w locie. `body.pitch: 0` to ten sam surowy obrót co
 * "sit" (patrz schema.js), ale bez pracy stawów lotu.
 *
 * Tors, biodra, nogi i ręce NIE są zgadywane — wyciągnięte numerycznie
 * z wbudowanej animacji "idle" modelu xbot.glb (Mixamo), przez
 * scripts/extract-pose-from-animation.mjs: dopasowanie kątów każdej grupy
 * stawów tak, żeby jointRotation() odtworzyło obrót zmierzony na kościach
 * modelu w tej animacji (patrz nagłówek tego skryptu — wyprowadzenie wzoru
 * z retarget.js). Większość grup trafiła z błędem <1°; łokieć/kolano/kostka
 * mają zauważalny błąd dopasowania (rząd 10-30°), ale to i tak dopasowania
 * do wartości BLISKICH zeru (lekko ugięte kolano, nie sztywna noga) — więc
 * nawet niedoskonałe, są bliżej naturalnego stania niż strzał z palca.
 *
 * Wcześniej była tu też podniesiona, machająca prawa ręka (ręcznie dobrana,
 * bo żadna z siedmiu animacji modelu nie macha) — właściciel: brzydkie,
 * niepotrzebne. Usunięte, obie ręce wracają do symetrycznej bazy z animacji.
 */
export const doorNeutral = definePose({
  id: 'door-neutral',
  name: 'Neutral Door',
  orientation: 'door',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // --- z animacji "idle", t=0 ---
    // turn wyzerowany: obrót miednicy wokół pionu (z animacji, -4°) łamał
    // test symetrii lewo-prawo (verify-poses.mjs) — matematycznie, w
    // przeciwieństwie do tilt/roll, obrót wokół Y nie zachowuje warunku
    // "lewa strona jest lustrem prawej". Dla "baczności" zero i tak pasuje
    // lepiej niż artefakt jednego waypointu animacji oddechu.
    pelvis: { tilt: 4, roll: 0, turn: 0 },
    // sideBend/twist wyzerowane z tego samego powodu co pelvis.turn wyżej —
    // to osie, które przy niezerowej wartości łamią test symetrii (ramiona
    // wiszą pod spineC, więc skręt/przechył kręgosłupa rusza nimi asymetrycznie).
    spineLower: { arch: 2, sideBend: 0, twist: 0 },
    spineMid: { arch: 4, sideBend: 0, twist: 0 },
    spineUpper: { arch: 4, sideBend: 0, twist: 0 },
    head: { pitch: -5, tilt: -2, turn: -3 },
    clavicle: { lift: -13, forward: 2 },
    // abduct podbity z wyciągniętych z animacji 14 st. — ręce sklejone z
    // ciałem wyglądały dziwnie (właściciel); trochę więcej odstępu czyta się
    // jako zwykłe wyprostowane stanie, nie sztywność.
    shoulder: { twist: -31, abduct: 22, forward: 0 },
    elbow: { bend: 9 },
    hip: { extend: -6, spread: 8, rotate: 10 },
    knee: { bend: 7 },
    ankle: { point: 0, roll: 1 },
  },

  cues: [
    'Stopy na szerokość barków, ciężar równo na obu nogach.',
    'Ręce swobodnie wzdłuż ciała — to poza czekania, nie lotu.',
    'Wzrok prosto w tunel.',
  ],
});
