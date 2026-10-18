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
  orientation: 'head-up',

  // Głowa w górę — postać "stoi" względem osi tunelu.
  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Był jeden kąt `spine.arch: -8` — patrz belly/neutral.js dla wyjaśnienia
    // migracji (-3-3-2=-8, ta sama krzywizna).
    spineLower: { arch: -3 },
    spineMid: { arch: -3 },
    spineUpper: { arch: -2 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // IBA Neutral Head Up: ręce na wysokości barków (trzecie z „trzech 90°”); było 60.
    shoulder: { abduct: 85, forward: 15, twist: 10 },
    elbow: { bend: 30 },
    // Uwaga: przy udach wyprowadzonych w przód kolana rozstawia `rotate`,
    // a nie `spread` — patrz podpowiedź przy suwaku.
    // Kolana ok. szerokości barków, pięty pod kolanami (IBA, Skydive Mag); rotate 35 dawało
    // rozkrok „sumo” ze stopami na zewnątrz — widok z przodu 2026-10-18.
    hip: { spread: 10, extend: -85, rotate: 15 },
    knee: { bend: 90 },
    ankle: { point: -10 },
  },

  cues: [
    'Uda równolegle do siatki, kolana pod kątem prostym.',
    'Kolana rozstawione, golenie pionowo w dół.',
    'Ramiona nisko, dłonie w polu widzenia.',
    'Waypoint otwarta, nie garb się do przodu.',
  ],
});
