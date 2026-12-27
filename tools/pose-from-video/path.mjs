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
 *
 * With the film's camera read off the picture (`camera.py`: frames carry `up`, `share` and `shot`, `film` its
 * size and lens) less is assumed, shot by shot (`measured`): the camera's tilt and roll are the measured ones
 * and may change from frame to frame, so a flyer's own steady slant stays his, and a camera that follows him up
 * the tunnel puts him higher instead of leaving him in the middle of the picture. A shot whose pictures show
 * too few verticals is read the old way.
 *
 * A camera that was measured (`camera`, fixed-camera.mjs) leaves nothing to assume (`calibrated`).
 */
import * as THREE from 'three';
import { median } from './fit.mjs';
import { FLIGHT_LIMIT } from '../../src/anim/clip.js';
import { FILM_CAMERA, FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);
const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const bodyTurn = ({ pitch = 0, yaw = 0, roll = 0 }) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(pitch), rad(yaw), rad(roll)));

// A frame's reading of the chamber's verticals counts when it passes all of SURE. On a close-up of the flyer
// the lines that agree are often not the chamber's (a quarter of the length, or more but lying across), and the
// reading jumps by tens of degrees from frame to frame; RealFly's shots give 0.38-0.7 of the length and move by
// at most 6° in 0.1 s while the camera swings up the tunnel.
const SURE = {
  share: 0.3, // of the picture's line length agrees
  roll: rad(30), // a camera is held upright; asked only while it looks less than STEEP up or down
  steep: rad(60),
  turn: [rad(4), rad(80)], // from a neighbouring reading: this much, plus this much per second between them
  apart: 0.3, // seconds within which a neighbouring reading must confirm it
  cover: 0.5, // of a shot's frames must pass, or the shot is read the old way
};
// How long one frame's reading of the verticals speaks for, as the sigma of a bell in seconds: with a frame every
// 0.1 s nearly its own alone. The readings are steady to a fraction of a degree, and a wider bell holds back a
// camera that swings 60° a second, most at the ends of a shot, where there are neighbours on one side only.
const STEADY = 0.05;
// The part of a shot's frames that lie lower than "flight altitude": a flight that goes up the tunnel and comes
// back starts and ends there, and one that stays in place is all there anyway.
const LOW = 0.2;

/**
 * Per frame `{ at, turn }`: the hips in the tunnel frame (Vector3, metres) and the rotation laid over the
 * catalog pose's own `body`, so the flyer's orientation in the tunnel is `turn · Euler(body)`. In a shot with a
 * measured camera also `eye`, the film's camera there: `{ at, turn }` in the tunnel frame and `fov`, its
 * vertical field of view in degrees. With `camera` the frames were fitted turned towards the flyer and carry that
 * turn as `look` (`towards` of fixed-camera.mjs); `size` is the flyer's height over the rig's.
 */
export function flightPath(frames, { distance = FILM_CAMERA.distance, angle = FILM_CAMERA.angle, film = null, camera = null, size = 1 } = {}) {
  if (camera) return calibrated(frames, camera, size);
  const side = {
    distance,
    toCamera: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)),
    right: new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle)),
    fromCamera: new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - angle),
  };
  const out = new Array(frames.length);
  const shots = new Map();
  frames.forEach((f, k) => shots.set(f.shot ?? 0, [...(shots.get(f.shot ?? 0) ?? []), k]));
  for (const ks of shots.values()) {
    const own = ks.map((k) => frames[k]);
    const focal = film && (film.focal ?? distance * median(own.map((f) => f.camera.s)));
    const ups = film ? verticals(own, film, focal) : [];
    const placed = ups.length && ups.length >= SURE.cover * own.length ? measured(own, ups, film, focal, side) : assumed(own, side, film && deg(2 * Math.atan(film.height / 2 / focal)));
    ks.forEach((k, j) => (out[k] = placed[j]));
  }

  // A flight through the whole height of the chamber would dip under the net with its middle at flight
  // altitude: then all of it goes up, so that its low end (5 % of frames lie lower) is as low as a flyer gets.
  const heights = out.map((o) => o.at.y).sort((a, b) => a - b);
  const lift = Math.max(0, FLIGHT_LIMIT.minY - heights[Math.floor(heights.length / 20)]);
  out.forEach((o) => {
    o.at.y += lift;
    if (o.eye) o.eye.at.y += lift;
    if (o.from) o.from.y += lift;
  });
  return out;
}

/**
 * The hips from the camera (metres) and the body's turn, for a camera turned `eye` in the tunnel, out of the weak
 * perspective camera of one fitted frame: they lie on the ray through their pixel, `focal / s` ahead.
 */
function hipsFrom({ rx, ry, rz, s, tx, ty }, eye, { width, height }, focal) {
  const at = new THREE.Vector3((tx - width / 2) / s, (height / 2 - ty) / s, -focal / s);
  // Off the middle of the picture the flyer is seen along a slanted ray, and the fit looks along that ray.
  const ray = new THREE.Quaternion().setFromUnitVectors(AHEAD, at.clone().normalize());
  const fitted = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  return { at: at.applyQuaternion(eye), turn: eye.clone().multiply(ray).multiply(fitted) };
}

/**
 * A film from a camera measured once: where it stands and looks is known, so every frame is placed by itself and the
 * flight comes out in the tunnel's own axes, heights and distances. Only how far the flyer is still comes from how
 * big he looks, so a man taller than the rig (`size`) stands that much farther than the rig would; unless other cameras
 * saw him too and the frame says how far ahead he is (`away`, join.mjs).
 */
function calibrated(frames, camera, size) {
  const stand = new THREE.Vector3(...camera.at);
  const eye = { at: stand, turn: new THREE.Quaternion(...camera.turn).normalize(), fov: deg(2 * Math.atan(camera.height / 2 / camera.focal)) };
  return frames.map((f) => {
    const { at, turn } = hipsFrom(f.camera, new THREE.Quaternion(...f.look), camera, camera.focal);
    return { at: at.multiplyScalar(f.away ? (f.away * f.camera.s) / camera.focal : size).add(stand), turn, eye };
  });
}

/**
 * A shot with nothing known of its camera: it stands level on the audience's side, `distance` from the axis. With a
 * film (`fov`, its vertical field of view) the frames also carry that camera as `eye`, a start for `camera-fit.mjs`.
 */
function assumed(frames, { distance, toCamera, right, fromCamera }, fov) {
  const camera = new THREE.Vector3().copy(FLIGHT_ORIGIN).addScaledVector(toCamera, distance);
  const cameras = frames.map((f) => f.camera);
  const middle = Object.fromEntries(['s', 'tx', 'ty'].map((k) => [k, median(cameras.map((c) => c[k]))]));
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
    return { at, turn: fromCamera.clone().multiply(ray).multiply(fitted), from: camera.clone() };
  });

  // Where "up" of the catalog pose points on average. Through a flip it points everywhere: nothing to level.
  const up = out.reduce((sum, { turn }) => sum.add(UP.clone().applyQuaternion(turn)), new THREE.Vector3()).divideScalar(out.length);
  if (up.length() > 0.5) {
    const level = new THREE.Quaternion().setFromUnitVectors(up.normalize(), UP);
    out.forEach((o) => o.turn.premultiply(level));
    // The camera goes round the flyer with him, or it would see him from another side than the film did.
    camera.sub(FLIGHT_ORIGIN).applyQuaternion(level).add(FLIGHT_ORIGIN);
    fromCamera = level.multiply(fromCamera);
  }
  if (fov) out.forEach((o) => (o.eye = { at: camera.clone(), turn: fromCamera, fov }));
  return out;
}

/**
 * The sure readings of the chamber's verticals among a shot's frames (SURE), in time order: `{ t, weight, up }`,
 * `up` being the tunnel's "up" in the camera's own axes (x right, y up, z towards the viewer) for a lens of
 * `focal` pixels.
 */
function verticals(frames, film, focal) {
  // `up` comes for a lens as long as the picture is wide and in the picture's axes (y down, z ahead).
  const ups = frames
    .filter((f) => f.up && f.share >= SURE.share)
    .map((f) => ({ t: f.t ?? 0, weight: f.share, up: new THREE.Vector3((f.up[0] * film.width) / focal, (-f.up[1] * film.width) / focal, -f.up[2]).normalize() }))
    .filter(({ up }) => Math.hypot(up.x, up.y) < Math.cos(SURE.steep) || Math.abs(Math.atan2(up.x, up.y)) < SURE.roll)
    .sort((a, b) => a.t - b.t);
  // Looking straight up the tunnel "up" lies along the view and its sign is a toss-up: each frame takes its
  // neighbour's side, starting from the frame where the camera is most upright.
  const upright = ups.reduce((best, u, i) => (u.up.y > ups[best].up.y ? i : best), 0);
  for (let i = upright + 1; i < ups.length; i++) if (ups[i].up.dot(ups[i - 1].up) < 0) ups[i].up.negate();
  for (let i = upright - 1; i >= 0; i--) if (ups[i].up.dot(ups[i + 1].up) < 0) ups[i].up.negate();
  const confirms = (a, b) => {
    const dt = Math.abs(a.t - b.t);
    return dt <= SURE.apart && a.up.angleTo(b.up) <= SURE.turn[0] + SURE.turn[1] * dt;
  };
  return ups.filter((u, i) => (ups[i - 1] && confirms(u, ups[i - 1])) || (ups[i + 1] && confirms(u, ups[i + 1])));
}

/**
 * A shot whose camera was read off the chamber's verticals (`ups`, from `verticals`). The lens is the film's
 * measured one, or the one that puts the flyer `distance` away (`focal`). The camera still faces the chamber
 * from the audience's side: the verticals say how it tilts and rolls, not where round the chamber it stands.
 *
 * ponytail: a camera that pans is read as a flyer moving across; follow the background between frames (the
 * matches `camera.py` already makes for the lens) once films with a panning camera matter.
 */
function measured(frames, ups, film, focal, { fromCamera }) {
  const fov = deg(2 * Math.atan(film.height / 2 / focal));
  const upAt = (t) => {
    // The bell is centred on the nearest sure frame, so a frame far from any takes after that one.
    const nearest = Math.min(...ups.map((u) => Math.abs(u.t - t)));
    return ups.reduce((sum, u) => sum.addScaledVector(u.up, u.weight * Math.exp(-0.5 * ((Math.abs(u.t - t) - nearest) / STEADY) ** 2)), new THREE.Vector3()).normalize();
  };

  const out = frames.map(({ t = 0, camera }) => {
    const eye = fromCamera.clone().multiply(new THREE.Quaternion().setFromUnitVectors(upAt(t), UP));
    return { ...hipsFrom(camera, eye, film, focal), eye: { turn: eye, fov } };
  });
  // Where the camera stands nobody said: there, from where the flyer's middle place across is the chamber's
  // axis and the low end of his flight is at flight altitude.
  const heights = out.map((o) => o.at.y).sort((a, b) => a - b);
  const stand = new THREE.Vector3(
    FLIGHT_ORIGIN.x - median(out.map((o) => o.at.x)),
    FLIGHT_ORIGIN.y - heights[Math.floor(heights.length * LOW)],
    FLIGHT_ORIGIN.z - median(out.map((o) => o.at.z))
  );
  out.forEach((o) => {
    o.at.add(stand);
    o.eye.at = stand.clone();
  });
  return out;
}

/**
 * The film's camera through the Track's time, for the studio to look through (`src/scene/filmEye.js`): a key
 * per placed frame, `t` counted from `start` as the Track's waypoints are, and `aspect`, the film's width over its
 * height. Null unless every frame has a camera.
 */
export function eyeTrack(placed, film, start = 0) {
  if (!placed.length || placed.some((p) => !p.eye)) return null;
  const round = (v, digits) => Number(v.toFixed(digits));
  const keys = [];
  for (const p of [...placed].sort((a, b) => a.t - b.t)) {
    const t = round(p.t - start, 3);
    if (keys.at(-1)?.t === t) continue; // overlapping segments fit a frame once per label
    keys.push({
      t,
      shot: p.shot ?? 0,
      at: p.eye.at.toArray().map((v) => round(v, 2)),
      turn: p.eye.turn.toArray().map((v) => round(v, 4)),
      fov: round(p.eye.fov, 1),
    });
  }
  return keys.length ? { aspect: round(film.width / film.height, 3), keys } : null;
}

// A frame this far (metres) from the middle of its neighbours' places was fitted to a wrong skeleton: a leg drawn
// down to the net doubles the fitted scale and brings the flyer metres nearer. On a reel shot from afar the
// usual distance is 0.2 m and such frames stand 1.3-2.7 m off.
const STRAY = 0.8;
// The neighbours: frames within this many seconds either way.
const NEIGHBOURS = 0.25;

/**
 * The frames of `flightPath` (with their `t`) that lie where their neighbours say the flyer was: within STRAY of
 * the median place of the frames around them. With fewer than three frames around there is nothing to compare.
 */
export function withoutStrays(placed) {
  return placed.filter((p) => {
    const near = placed.filter((q) => Math.abs(q.t - p.t) <= NEIGHBOURS + 1e-9);
    if (near.length < 3) return true;
    const middle = new THREE.Vector3(...['x', 'y', 'z'].map((k) => median(near.map((q) => q.at[k]))));
    return middle.distanceTo(p.at) <= STRAY;
  });
}

// How far in time a frame speaks for the waypoint, as the sigma of a bell in seconds. The place splits in two: the
// direction from the film's camera, which the picture holds well (`look`), and the distance along it, which comes
// from the silhouette's size and shook (`place`). Frame by frame the flyer sped up by 25 m/s² half the time on the
// whole-chamber reel and by 26 m/s² on the render with a known Track (true: 1.4); now 11 and 2.4, with the avatar
// 3 px off the flyer in the reel's picture (research 3.17). Smoothing the whole place by 0.4 s left it 39 px off.
// The turn stays narrow: the reel's flyer spins (SAM saw 61 turns over 60° in 0.3 s), a wider window cut them by half.
const HOLD = { place: 0.4, look: 0.07, turn: 0.1, unseen: 0.035 }; // unseen: a place without its camera

/**
 * The place at a waypoint from frames with their film camera (`eye.at` in a measured shot, `from` where the camera
 * is assumed): the direction from it as the nearest frames saw it, the distance along it over a wider window, only
 * frames of the nearest one's shot (a cut changes the camera). Without a camera the distance cannot be told from
 * the direction: the place is then all but the nearest frame's, as before.
 */
function placeAt(placed, bell) {
  const nearest = placed.reduce((a, b) => (bell(b, HOLD.look) > bell(a, HOLD.look) ? b : a));
  const shot = placed.filter((p) => (p.shot ?? 0) === (nearest.shot ?? 0));
  const cam = (p) => p.from ?? p.eye?.at;
  const mean = (pick, sigma) => {
    const sum = new THREE.Vector3();
    let weight = 0;
    for (const p of shot) {
      sum.addScaledVector(pick(p), bell(p, sigma));
      weight += bell(p, sigma);
    }
    return sum.divideScalar(weight);
  };
  if (!shot.every(cam)) return mean((p) => p.at, HOLD.unseen);
  const away = (p) => _v.copy(p.at).sub(cam(p));
  const look = mean((p) => away(p).normalize(), HOLD.look).normalize();
  // Where other cameras saw him too (`away`, join.mjs) the distance is as sure as the direction, and as quick.
  const distance = mean((p) => _w.setScalar(away(p).length()), shot.every((p) => p.away) ? HOLD.look : HOLD.place).x;
  return mean(cam, HOLD.look).addScaledVector(look, distance);
}
const [_v, _w] = [new THREE.Vector3(), new THREE.Vector3()];
// The frames a waypoint's place listens to (seconds each way); `draftClip` hands it these.
export const PLACE_REACH = 2.5 * HOLD.place;
// A frame turned further than this from the middle one was fitted the wrong way round, not turned that fast.
const FLIPPED = rad(45);
// The turn listens to frames this close in time (seconds each way): across a fast spin a wider window has no middle.
const TURN_REACH = 0.15 + 1e-9;

/**
 * Several frames of `flightPath` as one waypoint at film time `t` (frames carry their own `t`; without it they
 * count alike): the place, and the turn split into `heading` (degrees about the vertical) and `body`, the angles
 * that replace the catalog pose's (`base.body`) so that the player's `Ry(heading) · Euler(body)` is that turn. All
 * of the tilt goes in: dropping what looked like the fit's wobble left the avatar 4 cm off the film (research
 * 3.10), and a waypoint every 0.1 s shows it anyway.
 */
export function waypointAt(placed, base, t = null) {
  const bell = (p, sigma) => (t === null ? 1 : Math.exp(-0.5 * ((p.t - t) / sigma) ** 2) + 1e-12);
  const { x, y, z } = placeAt(placed, bell);
  const at = { x, y, z };
  // The frame whose turn is nearest to all the others, then the mean of those that agree with it; only frames near
  // in time, however far the place listens: across a fast spin a wide window has no middle turn.
  // With waypoints sparser than the turn's reach (`--every 0.5`) none may be that close: then the nearest one.
  const close = t === null ? placed : placed.filter((p) => Math.abs(p.t - t) <= TURN_REACH);
  const turning = close.length ? close : [placed.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))];
  const apart = (a) => turning.reduce((sum, b) => sum + a.turn.angleTo(b.turn), 0);
  const middle = turning.reduce((best, p) => (apart(p) < apart(best) ? p : best)).turn;
  const mean = new THREE.Quaternion(0, 0, 0, 0);
  for (const p of turning) {
    if (p.turn.angleTo(middle) > FLIPPED) continue;
    const w = bell(p, HOLD.turn) * (p.turn.dot(middle) < 0 ? -1 : 1); // q and -q are one rotation
    mean.set(mean.x + w * p.turn.x, mean.y + w * p.turn.y, mean.z + w * p.turn.z, mean.w + w * p.turn.w);
  }
  mean.normalize();
  const heading = 2 * Math.atan2(mean.y, mean.w);
  const tilt = new THREE.Quaternion().setFromAxisAngle(UP, -heading).multiply(mean);
  const e = new THREE.Euler().setFromQuaternion(tilt.multiply(bodyTurn(base?.body ?? {})));
  return { at, heading: deg(Math.atan2(Math.sin(heading), Math.cos(heading))), body: { pitch: deg(e.x), yaw: deg(e.y), roll: deg(e.z) } };
}
