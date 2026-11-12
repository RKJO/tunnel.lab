import * as THREE from 'three';

/*
 * The film's camera, for a Track drafted from a film (`eye` in its file, tools/pose-from-video/path.mjs
 * `eyeTrack`): the studio looks at the avatar from where the film looked at the flyer, tilts as the film's
 * camera tilted and jumps where the film cuts to another shot.
 */

const next = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };

/**
 * The camera at Track time `t`, written into `out` (`position`, `quaternion`, `fov` in degrees, `aspect`).
 * Between two keys of one shot it moves evenly; across a cut it holds the last key and jumps at the next one.
 */
export function eyeAt(eye, t, out) {
  const { keys } = eye;
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  const [from, to] = [keys[i], keys[i + 1]];
  out.position.fromArray(from.at);
  out.quaternion.fromArray(from.turn);
  out.fov = from.fov;
  out.aspect = eye.aspect;
  if (to && to.shot === from.shot && t > from.t) {
    const k = (t - from.t) / (to.t - from.t);
    out.position.lerp(next.at.fromArray(to.at), k);
    out.quaternion.slerp(next.turn.fromArray(to.turn), k);
    out.fov += (to.fov - from.fov) * k;
  }
  return out;
}

const ahead = new THREE.Vector3();

/**
 * The film's picture as a plane `distance` metres in front of the film's camera (`filmed`, as `eyeAt` writes it),
 * exactly as large as the film's view there: `out.position`, `out.quaternion` and `out.scale` (width, height, 1)
 * for a 1 x 1 plane, so the film lies over the scene where its camera saw it.
 */
export function filmPlane(filmed, distance, out) {
  const height = 2 * distance * Math.tan(THREE.MathUtils.degToRad(filmed.fov) / 2);
  out.quaternion.copy(filmed.quaternion);
  out.position.copy(filmed.position).add(ahead.set(0, 0, -distance).applyQuaternion(filmed.quaternion));
  out.scale.set(height * filmed.aspect, height, 1);
  return out;
}

/**
 * The vertical field of view (degrees) that shows in a pane of `pane` aspect all that a film of `aspect` shows
 * with `fov`: a pane narrower than the film opens up until the film's width fits.
 */
export function fovFor(fov, aspect, pane) {
  if (pane >= aspect) return fov;
  const { degToRad, radToDeg } = THREE.MathUtils;
  return radToDeg(2 * Math.atan((Math.tan(degToRad(fov) / 2) * aspect) / pane));
}
