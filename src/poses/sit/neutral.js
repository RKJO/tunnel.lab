import { definePose } from '../schema.js';

/**
 * Neutral Head Up — IBA Level 3.
 *
 * Jest tu poza kolejnością (Milestone 1 to belly), bo dowodzi głównej tezy
 * schematu: to NIE jest osobna animacja. Ta sama praca stawów co w belly,
 * inne `body.pitch`. Jeden rig, cztery bazowe orientacje.
 */
export const sitNeutral = definePose({
  id: 'sit-neutral',
  name: 'Neutral Head Up (sit)',
  category: 'sit',

  // Głowa w górę — postać "stoi" względem osi tunelu.
  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    spine: { arch: -8 },
    neck: { pitch: 0 },
    shoulder: { abduct: 62, forward: 22 },
    elbow: { bend: 28 },
    hip: { spread: 26, extend: -75 },
    knee: { bend: 88 },
  },

  cues: [
    'Uda równolegle do siatki, kolana pod kątem prostym.',
    'Ramiona nisko, dłonie w polu widzenia.',
    'Klatka otwarta, nie garb się do przodu.',
  ],
});
