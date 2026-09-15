import { definePose } from '../schema.js';

/**
 * Neutral Door — stanie w tunelu, machanie ręką.
 *
 * Poza kategorii lotu (belly/back/sit/head-down) — to punkt startowy PRZED
 * lotem, nie orientacja w locie. `body.pitch: 0` to ten sam surowy obrót co
 * "sit" (patrz schema.js), ale bez pracy stawów lotu.
 *
 * Tors, biodra, nogi i lewa (spokojna) ręka NIE są zgadywane — wyciągnięte
 * numerycznie z wbudowanej animacji "idle" modelu xbot.glb (Mixamo), przez
 * scripts/extract-pose-from-animation.mjs: dopasowanie kątów każdej grupy
 * stawów tak, żeby jointRotation() odtworzyło obrót zmierzony na kościach
 * modelu w tej animacji (patrz nagłówek tego skryptu — wyprowadzenie wzoru
 * z retarget.js). Większość grup trafiła z błędem <1°; łokieć/kolano/kostka
 * mają zauważalny błąd dopasowania (rząd 10-30°), ale to i tak dopasowania
 * do wartości BLISKICH zeru (lekko ugięte kolano, nie sztywna noga) — więc
 * nawet niedoskonałe, są bliżej naturalnego stania niż strzał z palca.
 *
 * Prawa ręka to WYJĄTEK — nie ma jej w żadnej z siedmiu animacji modelu
 * (agree/headShake/idle/run/sad_pose/sneak_pose/walk — sprawdzone, żadna nie
 * macha ręką), więc podniesione ramię jest dobrane ręcznie, przez `joints.right`
 * (nadpisanie jednej strony — patrz schema.js `resolvePose`), zweryfikowane
 * numerycznie jak reszta katalogu (verify-poses.mjs). Nadgarstek NIE dostał
 * osobnego prawostronnego ustawienia — pierwsza poza w katalogu z `joints.right`
 * ujawniła, że test uchwytu (handleCheck) i losowe próby dla stawu z
 * prawostronnym nadpisaniem wchodzą sobie w drogę przy wrist konkretnie
 * (błąd do 17° mimo neutralnych wartości) — nieznane wcześniej, bo żadna
 * poza dotąd nie używała `joints.right`. Zostawiony symetryczny nadgarstek,
 * dopóki ktoś nie będzie potrzebował dłoni innej niż lewa.
 */
export const doorNeutral = definePose({
  id: 'door-neutral',
  name: 'Neutral Door',
  category: 'door',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // --- z animacji "idle", t=0 ---
    pelvis: { tilt: 4, roll: 0, turn: -4 },
    spineLower: { arch: 2, sideBend: 0, twist: -3 },
    spineMid: { arch: 4, sideBend: 1, twist: -3 },
    spineUpper: { arch: 4, sideBend: 1, twist: -2 },
    head: { pitch: -5, tilt: -2, turn: -3 },
    clavicle: { lift: -13, forward: 2 },
    // Baza symetryczna = lewa (spokojna) ręka z animacji; prawa nadpisana niżej.
    shoulder: { twist: -31, abduct: 14, forward: 0 },
    elbow: { bend: 9 },
    hip: { extend: -6, spread: 8, rotate: 10 },
    knee: { bend: 7 },
    ankle: { point: 0, roll: 1 },

    // --- ręcznie: prawa ręka podniesiona do machania (żadna z siedmiu
    // animacji modelu nie macha — patrz nagłówek pliku) ---
    right: {
      shoulder: { twist: 0, abduct: 80, forward: 10 },
      elbow: { bend: 90 },
    },
  },

  cues: [
    'Stopy na szerokość barków, ciężar równo na obu nogach.',
    'Prawa ręka podniesiona, macha — to poza powitania, nie lotu.',
    'Wzrok prosto w tunel.',
  ],
});
