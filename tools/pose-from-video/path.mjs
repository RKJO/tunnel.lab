/**
 * The flight from the film: where the hips are in the chamber and how the body is turned there, read from the
 * weak perspective camera each frame was fitted with (`fit.mjs`).
 *
 * The film says nothing about the chamber, so the camera is assumed (FILM_CAMERA): it stands still on the
 * audience's side, `distance` from the axis, and the flyer's middle position over the fitted frames is the
 * chamber axis at flight altitude (higher when the flight would otherwise reach under the net). From there:
 *  - across and up: the hips' offset in the picture over the fitted scale (px/m), so it comes in metres
 *    whatever the lens;
 *  - towards the camera: the silhouette's size against its median, `distance · (median s / s − 1)`. This is the
 *    weak coordinate: a pose fitted 5 % too small reads as 0.2 m farther away;
 *  - turn: the fitted camera rotation as seen from that side. Its part about the vertical becomes the
 *    waypoint's `heading`, the rest tilts the body away from the catalog pose (`tune.body`). The tilt all
 *    frames share is taken for the camera's own (a phone looking up at the flight) and removed.
 */
import * as THREE from 'three';
import { median } from './fit.mjs';
import { FLIGHT_LIMIT } from '../../src/anim/clip.js';
import { FILM_CAMERA, FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);
const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const bodyTurn = ({ pitch = 0, yaw = 0, roll = 0 }) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(pitch), rad(yaw), rad(roll)));

/**
 * Per frame `{ at, turn }`: the hips in the tunnel frame (Vector3, metres) and the rotation laid over the
 * catalog pose's own `body`, so the flyer's orientation in the tunnel is `turn · Euler(body)`.
 */
export function flightPath(frames, { distance = FILM_CAMERA.distance, angle = FILM_CAMERA.angle } = {}) {
  const cameras = frames.map((f) => f.camera);
  const middle = Object.fromEntries(['s', 'tx', 'ty'].map((k) => [k, median(cameras.map((c) => c[k]))]));
  const toCamera = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const right = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
  const fromCamera = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - angle);

  const out = cameras.map(({ rx, ry, rz, s, tx, ty }) => {
    const [x, y, depth] = [(tx - middle.tx) / s, (middle.ty - ty) / s, (distance * middle.s) / s];
    const at = new THREE.Vector3()
      .copy(FLIGHT_ORIGIN)
      .addScaledVector(right, x)
      .addScaledVector(UP, y)
      .addScaledVector(toCamera, distance - depth);
    // Off the middle of the picture the flyer is seen along a slanted ray, and the fit looks along that ray.
    const ray = new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(x, y, -depth).normalize());
    const fitted = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return { at, turn: fromCamera.clone().multiply(ray).multiply(fitted) };
  });

  // A flight through the whole height of the chamber would dip under the net with its middle at flight
  // altitude: then all of it goes up, so that its low end (5 % of frames lie lower) is as low as a flyer gets.
  const heights = out.map((o) => o.at.y).sort((a, b) => a - b);
  const lift = Math.max(0, FLIGHT_LIMIT.minY - heights[Math.floor(heights.length / 20)]);
  out.forEach((o) => (o.at.y += lift));

  // Where "up" of the catalog pose points on average. Through a flip it points everywhere: nothing to level.
  const up = out.reduce((sum, { turn }) => sum.add(UP.clone().applyQuaternion(turn)), new THREE.Vector3()).divideScalar(out.length);
  if (up.length() > 0.5) {
    const level = new THREE.Quaternion().setFromUnitVectors(up.normalize(), UP);
    out.forEach((o) => o.turn.premultiply(level));
  }
  return out;
}

// What the fit's camera wobbles by on a steady pose (research 3.9: 2-5° upright, 14° on the belly): a tilt up
// to the first is dropped, from the second on it counts in full, in between it fades in so nothing snaps.
const TILT = [10, 30];

/**
 * Several frames of `flightPath` as one waypoint: the middle position, the middle turn split into `heading`
 * (degrees about the vertical) and, when the rest tilts the body by more than the fit's own wobble (TILT), the
 * `body` angles that replace the catalog pose's (`base.body`).
 */
export function waypointAt(placed, base) {
  const at = Object.fromEntries(['x', 'y', 'z'].map((k) => [k, median(placed.map((p) => p.at[k]))]));
  // The frame whose turn is nearest to all the others: one frame fitted the wrong way round does not pull it.
  const apart = (a) => placed.reduce((sum, b) => sum + a.turn.angleTo(b.turn), 0);
  const mean = placed.reduce((best, p) => (apart(p) < apart(best) ? p : best)).turn;
  const heading = 2 * Math.atan2(mean.y, mean.w);
  const tilt = new THREE.Quaternion().setFromAxisAngle(UP, -heading).multiply(mean);
  const out = { at, heading: deg(Math.atan2(Math.sin(heading), Math.cos(heading))) };
  const share = THREE.MathUtils.smoothstep(deg(2 * Math.acos(Math.min(1, Math.abs(tilt.w)))), ...TILT);
  if (share > 0) {
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().slerp(tilt, share).multiply(bodyTurn(base?.body ?? {})));
    out.body = { pitch: deg(e.x), yaw: deg(e.y), roll: deg(e.z) };
  }
  return out;
}
