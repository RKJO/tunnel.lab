import { blendPoses, definePose } from '../poses/schema.js';
import { EXIT } from './skok.js';

/** Kto stoi w kabinie za wychodzącym i co robi w ujęciu. Czysta matematyka, rysuje to `Jumpers.jsx`. */
const pose = (id, joints) => definePose({ id, name: id, orientation: 'belly', body: { pitch: 90, roll: 0, yaw: 0 }, joints, cues: [] });

const LEGS = { hip: { extend: -14, spread: 9, rotate: 10 }, knee: { bend: 20 }, ankle: { point: -6, roll: -4 } };
const DOWN = { shoulder: { abduct: 20, forward: 8, twist: -20 }, elbow: { bend: 28 }, clavicle: { lift: 0, forward: 0 } };
const SPINE = { spineLower: { arch: -2 }, spineMid: { arch: -3 }, spineUpper: { arch: -3 } };

// Następny w kolejce: kuca przy prawej wrędze, trzyma się jej i wychyla za wychodzącym.
const NEXT_WAIT = pose('crew-next-wait', {
  spineLower: { arch: -6 }, spineMid: { arch: -6 }, spineUpper: { arch: -4 }, head: { pitch: 8 }, ...DOWN,
  hip: { extend: -50, spread: 13, rotate: 12 }, knee: { bend: 62 }, ankle: { point: -20, roll: -6 },
  left: { shoulder: { abduct: 62, forward: 20, twist: 62 }, elbow: { bend: 92 } },
});
const NEXT_LOOK = pose('crew-next-look', {
  spineLower: { arch: -14 }, spineMid: { arch: -12 }, spineUpper: { arch: -8 }, head: { pitch: -14 }, ...DOWN,
  hip: { extend: -66, spread: 14, rotate: 12 }, knee: { bend: 72 }, ankle: { point: -24, roll: -6 },
  left: { shoulder: { abduct: 66, forward: 10, twist: 66 }, elbow: { bend: 84 } },
});
// Drugi: stoi głębiej i trzyma się liny nad głową.
const ROPE_WAIT = pose('crew-rope-wait', {
  ...SPINE, ...DOWN, ...LEGS, head: { pitch: 4 },
  right: { clavicle: { lift: 12 }, shoulder: { abduct: 128, forward: 18, twist: 70 }, elbow: { bend: 58 } },
});
const ROPE_LOOK = pose('crew-rope-look', {
  spineLower: { arch: -8 }, spineMid: { arch: -7 }, spineUpper: { arch: -6 }, head: { pitch: -10 }, ...DOWN,
  hip: { extend: -26, spread: 11, rotate: 10 }, knee: { bend: 30 }, ankle: { point: -10, roll: -4 },
  right: { clavicle: { lift: 12 }, shoulder: { abduct: 128, forward: 30, twist: 70 }, elbow: { bend: 48 } },
});
// Trzeci: sprawdza wysokościomierz na lewym nadgarstku, po wyjściu podnosi głowę.
const ALTI = pose('crew-alti', {
  ...SPINE, ...DOWN, ...LEGS, head: { pitch: -24 },
  left: { shoulder: { abduct: 30, forward: 48, twist: -35 }, elbow: { bend: 96 } },
});
const ALTI_LOOK = pose('crew-alti-look', {
  ...SPINE, ...DOWN, ...LEGS, head: { pitch: 0 },
  left: { shoulder: { abduct: 24, forward: 26, twist: -30 }, elbow: { bend: 70 } },
});

/** `at` = stopy w układzie samolotu (ku dziobowi od krawędzi bramy, w prawo), `turn` = kurs (−90 = twarzą do bramy). */
export const CREW = [
  { id: 'next', at: [0.5, 0.36], turn: -112, size: 0.99, suit: '#6b2f27', from: NEXT_WAIT, to: NEXT_LOOK, when: [0.05, 1.1], lean: [4, 10], phase: 0 },
  { id: 'rope', at: [1.45, -0.22], turn: -84, size: 1, suit: '#44587c', from: ROPE_WAIT, to: ROPE_LOOK, when: [0.35, 1.3], lean: [2, 7], phase: 1.7 },
  { id: 'alti', at: [2.15, 0.42], turn: -100, size: 0.97, suit: '#77736a', from: ALTI, to: ALTI_LOOK, when: [-0.5, 0.9], lean: [1, 2], phase: 3.9 },
];

const smoother = (v) => { const u = Math.min(1, Math.max(0, v)); return u * u * u * (u * (6 * u - 15) + 10); };

/** Poza w chwili `T`: przejście z czekania w patrzenie i drobny ruch ciała, które łapie równowagę. */
export function crewPose(who, T) {
  const u = smoother((T - EXIT - who.when[0]) / who.when[1]);
  const body = blendPoses(who.from, who.to, u);
  const sway = Math.sin(T * 1.9 + who.phase) + 0.5 * Math.sin(T * 3.1 + who.phase * 2);
  return {
    pose: { ...body, joints: { ...body.joints, head: { ...body.joints.head, pitch: (body.joints.head?.pitch ?? 0) + 2.2 * Math.sin(T * 1.3 + who.phase) } } },
    lean: who.lean[0] + (who.lean[1] - who.lean[0]) * u + 0.7 * sway,
    turn: who.turn + 1.6 * Math.sin(T * 0.9 + who.phase),
  };
}
