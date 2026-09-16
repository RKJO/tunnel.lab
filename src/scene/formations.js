import * as THREE from 'three';
import { frontAngle } from '../anim/facing.js';
import { supportAt } from './rig.js';
import { bellyNeutral } from '../poses/belly/neutral.js';

/**
 * Konfiguracje formacji: ile flyerów naraz i skąd zaczynają względem siebie.
 *
 * Sztywno 1 / 2 / 4 — tak jak działy 2-way i 4-way w katalogu (`docs/plan.md`),
 * nie dowolne N. Rozstaw to punkt startowy do doprecyzowania ręcznie, nie
 * gotowa figura: komora ma ~1,09 m użytecznego promienia (`CHAMBER.radius -
 * FLYER_REACH_H`), więc cztery pełne sylwetki i tak stoją ciasno.
 */
export const FORMATION_COUNTS = [1, 2, 4];

/**
 * Zasięg do zmierzenia zawsze z "Neutral Belly", NIE z aktualnego
 * `DEFAULT_POSE_ID` — ten jest teraz pozycją wejściową "przy drzwiach"
 * (ręce przy sobie), więc jego własny zasięg do przodu nie mówi nic o tym,
 * jak blisko mogą stać dwaj flyerzy W LOCIE. Rozstaw formacji ma sens
 * policzony z pozycji, w której faktycznie wyciąga się ręce.
 */
const REACH_POSE = bellyNeutral;

/**
 * Jak daleko przed siebie sięga pozycja z wyciągniętymi rękami, w kierunku,
 * w którym patrzy. Dla "Neutral Belly" dłonie trzymane są przed twarzą
 * (patrz cue pozycji), więc to WŁAŚNIE one wystają najdalej w tym kierunku —
 * zmierzone na katalogu, nie zgadywane.
 */
const HAND_REACH = supportAt(REACH_POSE, THREE.MathUtils.radToDeg(frontAngle(REACH_POSE)));

/**
 * Rozstaw dwóch zwróconych do siebie flyerów, przy którym dłonie DOKŁADNIE
 * się stykają w połowie drogi — bliżej ciała by się nakładały, dalej dłonie
 * by nie sięgnęły. Właściciel: "mogę się tylko łapać rękami, ale nie
 * nakładać się". Ten sam rozstaw idzie na przeciwległe pary w czwórce
 * (diament), bo tam też patrzą na wprost siebie przez środek.
 */
const TOUCH_DISTANCE = HAND_REACH * 2;

export const FORMATION_PRESETS = {
  1: [{ x: 0, z: 0 }],
  2: [
    { x: -TOUCH_DISTANCE / 2, z: 0 },
    { x: TOUCH_DISTANCE / 2, z: 0 },
  ],
  4: [
    { x: 0, z: -TOUCH_DISTANCE / 2 },
    { x: -TOUCH_DISTANCE / 2, z: 0 },
    { x: TOUCH_DISTANCE / 2, z: 0 },
    { x: 0, z: TOUCH_DISTANCE / 2 },
  ],
};
