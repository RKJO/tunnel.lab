/**
 * A Track read from a film has a waypoint every tenth of a second. The same flight on as few of them as keep the
 * avatar where and how he flew: a line one can read, and few enough points to correct by hand in the studio.
 *
 * It starts from the first and the last waypoint; the moment that parts most from the full Track gets the next one,
 * until none parts by more than WITHIN, and then every waypoint the others can do without goes again.
 */
import * as THREE from 'three';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { makeRigBuffer, poseRig } from '../../src/scene/rig.js';

// How far the two may part: metres at the hips, degrees of the whole body, metres at a hand or a foot. A film from one
// camera does not know the flight better than that, so finer waypoints would only keep the reading's noise.
export const WITHIN = { place: 0.13, turn: 24, limb: 0.3 };
const ENDS = ['hand_left', 'hand_right', 'foot_left', 'foot_right'];
const APART = 0.2; // seconds: closer waypoints would only fight each other
// Going over the head takes 0.3-0.4 s, and two waypoints half a turn apart do not say which way round: where the Track
// would part by more than GROSS times WITHIN, one may stand this close.
const GROSS = 2.5;
const CLOSEST = 0.1;

/** `{ clip, off }`: the simplified Track and how far it parts from the full one at worst (`place` and `limb` metres, `turn` degrees). */
export function simplify(clip, poseOf, within = WITHIN) {
  const { waypoints } = clip;
  const tuned = waypoints.map((w) => applyOverrides(poseOf(w.poseId), w.tune ?? {}));
  const rig = makeRigBuffer();
  const flown = (kept) => {
    const track = defineClip({ ...clip, waypoints: kept.map((k) => waypoints[k]) });
    return waypoints.map(({ t }) => {
      const { at, orientation, pose } = sampleClip(track, t, null, { poseOf: (_, i) => tuned[kept[i]] });
      poseRig(pose, rig, { applyBodyOrientation: false });
      return { at: new THREE.Vector3().copy(at), orientation: orientation.clone(), ends: ENDS.map((joint) => rig.position[joint].clone()) };
    });
  };
  const full = flown(waypoints.map((_, k) => k));

  /** How far the Track on `kept` parts from the full one, and the waypoint to add (-1: none is needed or fits). */
  const judge = (kept) => {
    const off = { place: 0, turn: 0, limb: 0 };
    let [worst, add] = [1, -1];
    flown(kept).forEach(({ at, orientation, ends }, k) => {
      // Hands and feet as the body holds them: where the whole body is and how it is turned has its own two limits.
      const now = {
        place: at.distanceTo(full[k].at),
        turn: THREE.MathUtils.radToDeg(orientation.angleTo(full[k].orientation)),
        limb: Math.max(...ends.map((end, i) => end.distanceTo(full[k].ends[i]))),
      };
      let parts = 0;
      for (const what of Object.keys(off)) {
        off[what] = Math.max(off[what], now[what]);
        parts = Math.max(parts, now[what] / within[what]);
      }
      const apart = parts > GROSS ? CLOSEST : APART;
      if (parts > worst && kept.every((i) => Math.abs(waypoints[i].t - waypoints[k].t) >= apart - 1e-9)) [worst, add] = [parts, k];
    });
    return { off, add };
  };

  let kept = waypoints.length > 2 ? [0, waypoints.length - 1] : waypoints.map((_, k) => k);
  for (let { add } = judge(kept); add >= 0; { add } = judge(kept)) kept = [...kept, add].sort((a, b) => a - b);
  for (let k = 1; k < kept.length - 1; ) {
    const fewer = kept.filter((_, i) => i !== k);
    if (judge(fewer).add < 0) kept = fewer;
    else k += 1;
  }
  return { clip: defineClip({ ...clip, waypoints: kept.map((k) => waypoints[k]) }), off: judge(kept).off };
}
