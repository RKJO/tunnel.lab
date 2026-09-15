import { resolvePose } from '../poses/schema.js';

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

const PROFILE = {
  // Belly jest najstabilniejszą pozycją — duża powierzchnia, mało korekt.
  belly: {
    roll: 2.0, yaw: 2.6, pitch: 1.1,
    arch: 1.8, abduct: 2.0, elbow: 2.6, knee: 3.0, spread: 1.6,
    bob: 0.045, sway: 0.05, surge: 0.035,
  },
  back: {
    roll: 2.4, yaw: 3.0, pitch: 1.3,
    arch: 2.0, abduct: 2.2, elbow: 2.8, knee: 3.2, spread: 1.8,
    bob: 0.05, sway: 0.055, surge: 0.04,
  },
  // Pozycje pionowe są nerwowe — mała powierzchnia, ciągła praca nóg.
  sit: {
    roll: 3.0, yaw: 4.2, pitch: 1.8,
    arch: 2.4, abduct: 3.0, elbow: 3.4, knee: 2.6, spread: 2.2,
    bob: 0.06, sway: 0.07, surge: 0.05,
  },
  'head-down': {
    roll: 3.4, yaw: 4.6, pitch: 2.0,
    arch: 2.6, abduct: 3.2, elbow: 3.6, knee: 2.8, spread: 2.4,
    bob: 0.065, sway: 0.075, surge: 0.055,
  },
  // Stanie, nie lot — bez szarpania wiatrem tunelu, tylko spokojny oddech.
  // Prawa ręka (machanie) dostaje osobny, większy ruch niżej, poza tym profilem.
  door: {
    roll: 0.6, yaw: 0.8, pitch: 0.4,
    arch: 0.6, abduct: 1.0, elbow: 1.2, knee: 0.8, spread: 0.6,
    bob: 0.015, sway: 0.015, surge: 0.01,
  },
};

const DEFAULT_PROFILE = PROFILE.belly;

const wave = (t, freq, phase = 0) => Math.sin((t * freq + phase) * Math.PI * 2);

/**
 * Machanie prawej ręki dla pozycji "door" — osobne od ogólnego drgania "w
 * wietrze" (`side()` niżej), bo to jedyna poza w katalogu bez lotu: reszta
 * dostaje subtelny szum, ta ma dostawać widoczny, celowy ruch łokcia i barku,
 * inaczej "podniesiona ręka" tylko WYGLĄDA jak machanie, a się nie rusza.
 */
function waveHand(resolvedRight, category, t, a) {
  if (category !== 'door') return resolvedRight;
  return {
    ...resolvedRight,
    shoulder: {
      ...resolvedRight.shoulder,
      abduct: resolvedRight.shoulder.abduct + wave(t, 0.8, 0) * 10 * a,
    },
    elbow: {
      ...resolvedRight.elbow,
      bend: resolvedRight.elbow.bend + wave(t, 0.8, 0.25) * 20 * a,
    },
  };
}

/**
 * Zwraca pozę z nałożonym ruchem plus przesunięcie całej postaci.
 *
 * `amount` = 0 wyłącza ruch i oddaje pozę bez zmian — do strojenia kątów,
 * gdzie drgania tylko przeszkadzają.
 */
export function windIdle(pose, time, amount = 1) {
  if (amount <= 0) return { pose, offset: [0, 0, 0] };

  const p = PROFILE[pose.category] ?? DEFAULT_PROFILE;
  const a = amount;
  const t = time;

  // Kończyny pracują niesymetrycznie — stąd przesunięcie fazowe stron.
  const side = (phase) => ({
    shoulder: {
      abduct: wave(t, F[2], phase) * p.abduct * a,
      forward: wave(t, F[3], phase + 0.31) * p.abduct * 0.6 * a,
    },
    elbow: { bend: wave(t, F[4], phase + 0.17) * p.elbow * a },
    hip: { spread: wave(t, F[1], phase + 0.44) * p.spread * a },
    knee: { bend: wave(t, F[5], phase + 0.23) * p.knee * a },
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
    return {
      ...base,
      shoulder: add(base.shoulder, d.shoulder),
      elbow: add(base.elbow, d.elbow),
      hip: add(base.hip, d.hip),
      knee: add(base.knee, d.knee),
    };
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
        left: jitterSide('left', 0),
        right: waveHand(jitterSide('right', 0.5), pose.category, t, a),
      },
    },
    // Dryf całej postaci: bujanie w pionie plus wędrowanie po komorze.
    offset: [
      wave(t, F[1], 0.29) * p.sway * a,
      wave(t, F[0]) * p.bob * a,
      wave(t, F[2], 0.71) * p.surge * a,
    ],
  };
}
