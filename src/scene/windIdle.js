import { orientationOf, resolvePose } from '../poses/schema.js';

/**
 * Ruch w wietrze — flyer nigdy nie stoi nieruchomo.
 *
 * W tunelu ciało cały czas pracuje: mikrokorekty, bujanie na poduszce
 * powietrznej, dryf. Statyczna postać wygląda jak manekin, nie jak lot.
 *
 * To nie jest symulacja aerodynamiki. To nałożone na pozę drgania z kilku
 * sinusów o niewspółmiernych częstotliwościach — nie widać zapętlenia, a
 * kosztuje tyle co nic. Lewa i prawa strona dostają przesunięcie fazowe, bo
 * człowiek nie macha kończynami symetrycznie.
 *
 * Prawdziwa aerodynamika, gdyby kiedyś powstała, sterowałaby tymi samymi
 * stawami i to wejście po prostu by ją zastąpiło.
 */

/** Częstotliwości w Hz, celowo niewspółmierne — cykl się nie powtarza. */
const F = [0.37, 0.53, 0.71, 0.89, 1.17, 1.43];

/**
 * Szybka warstwa (trzepot końcówek) — NAD pasmem wolnej (0.37–1.43 Hz),
 * dalej niewspółmierne. Struga od dołu szarpie najpierw tym, co luźne:
 * dłonie, stopy, głowa. Wchodzi dopiero z turbulencją.
 */
const FF = [2.3, 3.1, 3.7, 4.3];

/**
 * Amplitudy per kategoria — statyczna „ekspozycja na strugę": kategoria już
 * koduje, jak ciało stoi w wietrze (belly = duża powierzchnia i spokój,
 * pionowe = nerwowość). Klucze *Jit to trzepot szybkiej warstwy, w stopniach.
 */
const PROFILE = {
  // Belly jest najstabilniejszą pozycją — duża powierzchnia, mało korekt.
  belly: {
    roll: 2.0, yaw: 2.6, pitch: 1.1,
    arch: 1.8, abduct: 2.0, elbow: 2.6, knee: 3.0, spread: 1.6,
    bob: 0.045, sway: 0.05, surge: 0.035,
    wristJit: 6, ankleJit: 4, headJit: 2,
  },
  back: {
    roll: 2.4, yaw: 3.0, pitch: 1.3,
    arch: 2.0, abduct: 2.2, elbow: 2.8, knee: 3.2, spread: 1.8,
    bob: 0.05, sway: 0.055, surge: 0.04,
    wristJit: 6, ankleJit: 5, headJit: 2.5,
  },
  // Pozycje pionowe są nerwowe — mała powierzchnia, ciągła praca nóg.
  // Sit: nogi stoją w strudze, więc to kostki trzepoczą najmocniej.
  'head-up': {
    roll: 3.0, yaw: 4.2, pitch: 1.8,
    arch: 2.4, abduct: 3.0, elbow: 3.4, knee: 2.6, spread: 2.2,
    bob: 0.06, sway: 0.07, surge: 0.05,
    wristJit: 5, ankleJit: 7, headJit: 3,
  },
  // Head-down: ręce przy siatce siedzą w najszybszym powietrzu.
  'head-down': {
    roll: 3.4, yaw: 4.6, pitch: 2.0,
    arch: 2.6, abduct: 3.2, elbow: 3.6, knee: 2.8, spread: 2.4,
    bob: 0.065, sway: 0.075, surge: 0.055,
    wristJit: 7, ankleJit: 6, headJit: 3.5,
  },
  // Stanie, nie lot — bez szarpania wiatrem tunelu, tylko spokojny oddech.
  door: {
    roll: 0.6, yaw: 0.8, pitch: 0.4,
    arch: 0.6, abduct: 1.0, elbow: 1.2, knee: 0.8, spread: 0.6,
    bob: 0.015, sway: 0.015, surge: 0.01,
    wristJit: 1, ankleJit: 0.5, headJit: 0.5,
  },
};

const DEFAULT_PROFILE = PROFILE.belly;

/**
 * Sufit suwaka „Nawiew" (listwa nad sceną): suwak chodzi 0–100%, a 100% to nawiew 3 — trzy razy
 * mocniej niż do 14.10, kiedy 100% znaczyło 1 (właściciel: „większy zakres"). Liczba na suwaku
 * zostaje w skali 0–100% (decyzja 2026-09-23). `verify-poses` sprawdza szybę przy tym suficie.
 */
export const NAWIEW_MAX = 3;

const wave = (t, freq, phase = 0) => Math.sin((t * freq + phase) * Math.PI * 2);

/**
 * Zwraca pozę z nałożonym ruchem plus przesunięcie całej postaci.
 *
 * `nawiew` = 0 wyłącza ruch i oddaje pozę bez zmian (ta sama referencja) —
 * do strojenia kątów, gdzie drgania tylko przeszkadzają.
 *
 * Dwie warstwy: wolna (dzisiejsze mikrokorekty, skalowane nawiewem) i szybka
 * (trzepot dłoni/stóp/głowy, wchodzi z turbulencją). Obie moduluje obwiednia
 * porywów — iloczyn dwóch bardzo wolnych, niewspółmiernych sinusów, więc
 * wiatr „nadchodzi" nieregularnie zamiast buczeć ze stałą siłą.
 *
 * Kotwice: turbulencja=0 => dokładnie stary model przeskalowany nawiewem
 * (obwiednia=1, trzepot=0); seed przesuwa CZAS o niewspółmierne 7.31 s na
 * flyera, więc formacja nie faluje w lockstepie, a wzór pozostaje czysty.
 */
export function windIdle(pose, time, { nawiew = 0, turbulencja = 0 } = {}, seed = 0) {
  if (nawiew <= 0) return { pose, offset: [0, 0, 0] };

  const p = PROFILE[orientationOf(pose)] ?? DEFAULT_PROFILE;
  const t = time + seed * 7.31;
  const env = 1 + 0.6 * turbulencja * wave(t, 0.11, seed * 0.17) * wave(t, 0.047);
  const a = nawiew * env;
  const af = nawiew * turbulencja * env;

  // Kończyny pracują niesymetrycznie — stąd przesunięcie fazowe stron.
  const side = (phase) => ({
    shoulder: {
      abduct: wave(t, F[2], phase) * p.abduct * a,
      forward: wave(t, F[3], phase + 0.31) * p.abduct * 0.6 * a,
    },
    elbow: { bend: wave(t, F[4], phase + 0.17) * p.elbow * a },
    hip: { spread: wave(t, F[1], phase + 0.44) * p.spread * a },
    knee: { bend: wave(t, F[5], phase + 0.23) * p.knee * a },
    ...(turbulencja > 0 && {
      wrist: {
        bend: wave(t, FF[0], phase + 0.13) * p.wristJit * af,
        deviate: wave(t, FF[2], phase + 0.41) * p.wristJit * 0.6 * af,
      },
      ankle: {
        point: wave(t, FF[1], phase + 0.07) * p.ankleJit * af,
        roll: wave(t, FF[3], phase + 0.29) * p.ankleJit * 0.5 * af,
      },
    }),
  });

  const add = (base, delta) => {
    const out = { ...base };
    for (const k of Object.keys(delta)) out[k] = (base?.[k] ?? 0) + delta[k];
    return out;
  };

  /**
   * Drgania doliczamy do ROZWIĄZANEJ pozy strony, nie do wspólnej bazy.
   *
   * Wcześniej szło to prosto z `pose.joints.shoulder` i nadpisywało
   * `joints.left`/`right`, więc włączenie wiatru kasowało ręcznie ustawioną
   * asymetrię — a bez asymetrii nie ma turnów ani side slide'u.
   */
  const jitterSide = (sideName, phase) => {
    const base = resolvePose(pose, sideName);
    const d = side(phase);
    const out = { ...base };
    for (const group of Object.keys(d)) out[group] = add(base[group], d[group]);
    return out;
  };

  const j = pose.joints;

  return {
    pose: {
      ...pose,
      body: {
        pitch: pose.body.pitch + wave(t, F[0], 0.11) * p.pitch * a,
        yaw: pose.body.yaw + wave(t, F[1]) * p.yaw * a,
        roll: pose.body.roll + wave(t, F[2], 0.37) * p.roll * a,
      },
      joints: {
        ...j,
        // Był jeden `spine.arch` rozkładany wagą 0.4/0.35/0.25 po trzech
        // kręgach (rig.js) — teraz każdy kręg jest niezależny, więc drganie
        // trzeba dołożyć do każdego z osobna, w tej samej proporcji co dawna
        // waga, żeby efekt "oddychania" wyglądał identycznie jak wcześniej.
        spineLower: add(j.spineLower, { arch: wave(t, F[0], 0.63) * p.arch * a * 0.4 }),
        spineMid: add(j.spineMid, { arch: wave(t, F[0], 0.63) * p.arch * a * 0.35 }),
        spineUpper: add(j.spineUpper, { arch: wave(t, F[0], 0.63) * p.arch * a * 0.25 }),
        // Głowa tylko w szybkiej warstwie (dzieli się na szyję i głowę przez
        // `weight` w JOINT_TREE). Warunkowo, żeby kotwica turbulencja=0
        // oddawała DOKŁADNIE stary kształt pozy — bez grupy, której nie było.
        ...(turbulencja > 0 && {
          head: add(j.head, {
            pitch: wave(t, FF[0], 0.19) * p.headJit * af,
            turn: wave(t, FF[1], 0.47) * p.headJit * af,
            tilt: wave(t, FF[2], 0.05) * p.headJit * 0.7 * af,
          }),
        }),
        left: jitterSide('left', 0),
        right: jitterSide('right', 0.5),
      },
    },
    // Dryf całej postaci: bujanie w pionie plus wędrowanie po komorze.
    // Do pionu dochodzi szybki bob z turbulencją — struga od dołu podbija
    // całe ciało drobniej i częściej, niż ciało samo koryguje.
    offset: [
      wave(t, F[1], 0.29) * p.sway * a,
      wave(t, F[0]) * p.bob * a + wave(t, FF[1], 0.53) * 0.012 * af,
      wave(t, F[2], 0.71) * p.surge * a,
    ],
  };
}
