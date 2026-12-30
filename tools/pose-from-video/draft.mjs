/**
 * Draft Pose and Track from a video: keypoints from detect.py + the owner's labels "time -> catalog pose"
 * -> JSON for `import_poses --draft` and `import_clips --draft`. Nothing here publishes; the owner reviews
 * the sketch in the studio and moves values into the catalog by hand.
 *
 *   node draft.mjs work/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
 *     --segments 7-17:back-neutral,18-29:back-up,30-38:back-down --out-dir work/
 *
 * `--poses` is a JSON list of pose records (`npm run dump`, or the database's catalog), labels are their ids.
 * Each segment is fitted as one run of frames (`fitSequence`); `--drift` overrides how far a joint may move
 * between frames (0 = every frame alone, as before 2026-11-10). The Track follows the flight (`path.mjs`): the
 * film is taken to be shot from the audience's side, `--camera-distance` metres from the chamber axis. With
 * `--camera work/<id>.camera.json` (camera.py; taken by itself when it lies beside the keypoints) the camera's
 * tilt, the film's cuts and, where it could be measured, the lens come from the film, and the Track's file
 * carries the film's camera (`eye`) for the studio to look through. A `<id>.body3d.json` beside the keypoints
 * (body3d.py) gives the fit each point's depth in the frames it covers.
 *
 * `--camera cameras/<id>.json`, a camera measured once (calibrate.mjs), assumes nothing: the Track lies where the film
 * shows the flight. `--height` is then the flyer's, in metres: how far he is comes from how big he looks. Keypoints joined
 * from several films (join.mjs) say themselves how far and how tall he is.
 * `--track-only` drafts no Poses, `--simple` leaves the Track as few waypoints as it can do with (simplify.mjs).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { definePose, poseToJSON } from '../../src/poses/schema.js';
import { TUNABLE, applyOverrides, readAngle, setAngle } from '../../src/poses/tunable.js';
import { confidenceKey, fitSequence, median, samBend } from './fit.mjs';
import { settleCamera } from './camera-fit.mjs';
import { cameraFor, checkCamera, fixedEye, isFixed, viewOf } from './fixed-camera.mjs';
import { WITHIN, simplify } from './simplify.mjs';
import { PLACE_REACH, eyeTrack, flightPath, waypointAt, withoutStrays } from './path.mjs';
import { clampToChamber, clipToJSON, defineClip, flightLimit } from '../../src/anim/clip.js';
import { CHAMBER, DOOR, FILM_CAMERA, FLIGHT_ORIGIN, FLYER_HEIGHT } from '../../src/scene/dimensions.js';

const round = (v, step = 0.1) => Number((Math.round(v / step) * step).toFixed(3));
const rounded = (values, step) => Object.fromEntries(Object.entries(values).map(([key, v]) => [key, round(v, step)]));

/**
 * Median of every numeric leaf across objects of one shape (`{ joints: { left: { knee: { bend } } } }`).
 * A leaf absent from some trees takes `missing(path)` there (fitPose leaves out angles it did not move),
 * or is skipped when that gives undefined.
 */
export function medianTree(trees, missing = () => undefined, path = []) {
  const out = {};
  const keys = new Set(trees.flatMap((t) => Object.keys(t ?? {})));
  for (const key of keys) {
    const here = [...path, key];
    const sample = trees.map((t) => t?.[key]).find((v) => v !== undefined && v !== null);
    if (typeof sample === 'number') {
      const values = trees.map((t) => t?.[key] ?? missing(here)).filter((v) => v !== undefined);
      out[key] = round(median(values), 0.01);
    } else {
      out[key] = medianTree(trees.map((t) => t?.[key]), missing, here);
    }
  }
  return out;
}

/** The base pose's value at a `tune` path: `joints.<side>.<group>.<angle>` or `joints.<group>.<angle>`. */
const baseAt = (base) => (path) => {
  const [, a, b, c] = path;
  return c === undefined ? readAngle(base, { group: a, angle: b }) : readAngle(base, { group: b, angle: c }, a);
};
const notSeen = () => 0;

// A change smaller than this says nothing the catalog does not: the fit itself is off by 4-8° (research 3.8),
// and followed from frame to frame it leaves a degree or two on angles a lone frame would not touch.
const MIN_CHANGE = 3;

/** `tune` without the angles closer than MIN_CHANGE degrees to the base pose (`valueAt` = `baseAt(base)`). */
export function settle(tune, valueAt, path = []) {
  const out = {};
  for (const [key, value] of Object.entries(tune)) {
    const here = [...path, key];
    if (typeof value !== 'number') {
      const inner = settle(value, valueAt, here);
      if (Object.keys(inner).length) out[key] = inner;
    } else if (Math.abs(value - valueAt(here)) >= MIN_CHANGE) {
      out[key] = value;
    }
  }
  return out;
}

// A frame scored below `--min-score` (0.5) but above this is still the flyer, seen poorly (below it the detector
// took the glass or the chamber's frame for a person, GUESS in detect.py). The Track flies through such frames
// too: where the body is matters more than a hole, and a joint seen poorly leans on the catalog pose anyway.
// The drafted Poses keep to the surely seen frames.
const TRACK_MIN_SCORE = 0.3;

/**
 * Whether the detector drew the body the other way up than SAM 3D Body saw it (`spine` of body3d.py): its
 * hips-to-shoulders across the picture against SAM's pelvis-to-neck. On a reel shot from afar the unsure detector
 * now and then took the wrong turn of the picture and drew a flyer flying head down as one standing, legs down to
 * the net; the fit followed it round and back within 0.1-0.2 s (research 3.16). Only asked where SAM's spine lies
 * well across the picture and the four points are seen.
 */
const torsoOf = ({ spine, side }) => {
  const up = new THREE.Vector3(...spine.at(-1)).sub(new THREE.Vector3(...spine[0])).normalize();
  const across = new THREE.Vector3(...side);
  across.sub(up.clone().multiplyScalar(across.dot(up))).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, across.clone().cross(up)));
};

/**
 * `i` of the body3d.py frames (in time order) where SAM's torso lies turned over 90° from SAM's own neighbours on
 * both sides while those two agree within 45°: SAM's lone misreadings (one on the whole-chamber reel), which the
 * fit would follow round and back. Their depth and bend are left out.
 */
export function samLoners(frames) {
  const q = frames.map(torsoOf);
  const apart = (a, b) => q[a].angleTo(q[b]);
  return new Set(frames.filter((f, k) => k > 0 && k + 1 < frames.length && apart(k, k - 1) > Math.PI / 2 && apart(k, k + 1) > Math.PI / 2 && apart(k - 1, k + 1) < Math.PI / 4).map((f) => f.i));
}

export function upsideDown(kps, spine) {
  if (!spine || [5, 6, 11, 12].some((i) => !(kps[i]?.[2] >= 0.3))) return false;
  const mid = (a, b, k) => (kps[a][k] + kps[b][k]) / 2;
  const drawn = [mid(5, 6, 0) - mid(11, 12, 0), mid(5, 6, 1) - mid(11, 12, 1)]; // picture: y down
  const [neck, pelvis] = [spine.at(-1), spine[0]];
  const seen = [neck[0] - pelvis[0], pelvis[1] - neck[1]]; // SAM's y is up
  if (Math.hypot(...seen) < 0.3 * Math.hypot(neck[0] - pelvis[0], neck[1] - pelvis[1], neck[2] - pelvis[2])) return false;
  return drawn[0] * seen[0] + drawn[1] * seen[1] < 0; // more than 90° apart
}

// Below this median confidence a joint keeps its catalog value. How often a joint above it is wrong: README,
// „Pewność stawu”; the owner still reviews every value.
const MIN_CONFIDENCE = 0.5;

/** `tune` without joints seen too poorly, plus the confidence keys that were dropped. */
export function gate(tune, confidence) {
  const unseen = [];
  const joints = {};
  for (const [group, angles] of Object.entries(tune.joints ?? {})) {
    if (group === 'left' || group === 'right') {
      const side = Object.fromEntries(
        Object.entries(angles).filter(([g]) => {
          const ok = (confidence[confidenceKey(g, group)] ?? 0) >= MIN_CONFIDENCE;
          if (!ok) unseen.push(confidenceKey(g, group));
          return ok;
        })
      );
      if (Object.keys(side).length) joints[group] = side;
    } else if ((confidence[confidenceKey(group, null)] ?? 0) >= MIN_CONFIDENCE) {
      joints[group] = angles;
    } else {
      unseen.push(confidenceKey(group, null));
    }
  }
  return { tune: { ...tune, joints }, unseen: [...new Set(unseen)] };
}

const inSegment = (frames, { from, to }) => frames.filter((f) => f.t >= from && f.t <= to);

function metaOf(frames, id, extra) {
  return {
    source: { video: `youtube:${id}`, ...extra, frames: frames.length },
    confidence: medianTree(frames.map((f) => f.confidence), notSeen),
    residual_px: round(median(frames.map((f) => f.residualPx))),
  };
}

/** One Pose per labelled segment: the median `tune` of its frames laid over the catalog pose. `source` goes before the film's id in its meta. */
export function draftPose({ frames, segment, base, id, source }) {
  const used = inSegment(frames, segment);
  if (!used.length) throw new Error(`no fitted frames in ${segment.from}-${segment.to} s (${segment.label})`);
  const meta = metaOf(used, id, { ...source, t: [segment.from, segment.to], label: segment.label });
  const { tune, unseen } = gate(settle(medianTree(used.map((f) => f.tune), baseAt(base)), baseAt(base)), meta.confidence);
  return {
    ...applyOverrides(base, tune),
    id: `${base.id}-wideo-${id}`,
    name: `${base.name} (wideo ${id})`,
    meta: { ...meta, unseen },
  };
}

// How long a frame's angles speak for, as the sigma of a bell in seconds: with a frame every 0.1 s a waypoint
// listens to its own frame and about a third to each neighbour. Wider, the Track lags a fast flight (research 3.10).
const SMOOTH = 0.07;
// What the catalog pose weighs against the frames: it holds a joint only where nothing was surely seen.
const CATALOG = 0.05;
// A Track from a film keeps the flight as filmed: the hips stay inside the glass and the body above the net, but
// neither a silhouette's reach off the glass nor the studio's flight ceiling applies (real chambers are taller).
const GLASS = CHAMBER.radius - 0.2;

/** `at` on this side of the glass; with `door` it may also stand in the doorway, where there is none. */
export function behindGlass(at, limit, door) {
  const [along, aside] = [at.x * Math.cos(DOOR.angle) + at.z * Math.sin(DOOR.angle), at.x * Math.sin(DOOR.angle) - at.z * Math.cos(DOOR.angle)];
  const open = door && along > 0 && Math.abs(aside) < DOOR.width / 2;
  return clampToChamber(at, open ? { ...limit, radius: Infinity } : limit);
}

/** The angles at film time `t`: every control's mean over the frames, weighed by time and by how surely its points were seen. */
function anglesAt(frames, posed, base, t) {
  const bell = frames.map((f) => Math.exp(-0.5 * ((f.t - t) / SMOOTH) ** 2));
  let tune = {};
  for (const control of TUNABLE.filter((c) => c.group)) {
    for (const side of control.sided ? ['left', 'right'] : [null]) {
      const key = confidenceKey(control.group, side);
      const still = readAngle(base, control, side ?? 'left');
      let [sum, weight] = [CATALOG * still, CATALOG];
      frames.forEach((f, k) => {
        const w = bell[k] * (f.seen?.[key] ?? 0) ** 2;
        sum += w * readAngle(posed[k], control, side ?? 'left');
        weight += w;
      });
      if (Math.abs(sum / weight - still) >= 1) tune = setAngle(tune, control, side, round(sum / weight));
    }
  }
  return tune;
}

/**
 * The Track: a waypoint every `every` s through each segment, laid where the flyer was and turned the same way
 * (`flightPath` put `at` and `turn` on the frames), the body following the frames' fitted angles (`anglesAt`).
 * Nothing is gated here, unlike in the drafted Poses: a joint seen poorly leans on the catalog pose by its
 * weight, a joint seen well moves as it did in the film.
 */
export function draftClip({ frames, segments, every, id, poseOf, source, door = false }) {
  if (!(every > 0)) throw new Error(`--every must be a positive number of seconds, got ${every}`);
  const start = segments[0].from;
  const waypoints = [];
  const used = new Set();
  for (const segment of segments) {
    const base = poseOf(segment.label);
    // Where segments overlap a frame is fitted once per label; each segment follows its own fits.
    const own = inSegment(frames, segment).filter((f) => (f.label ?? segment.label) === segment.label);
    const posed = own.map((f) => applyOverrides(base, f.tune));
    for (let t = segment.from; t <= segment.to + 1e-9; t += every) {
      // A waypoint stands only where a frame is (within half a step). Where the detector lost the flyer the player
      // flies through the hole, from the last waypoint before it to the first after it: a waypoint copied from
      // the nearest frame stood still and then jumped (3 m in a tenth of a second on a reel shot from afar).
      if (!own.some((f) => Math.abs(f.t - t) <= every / 2 + 1e-9)) continue;
      // The frames around this instant: the place listens to a second each way, the turn to 0.15 s (waypointAt).
      const reach = Math.max(every / 2, PLACE_REACH) + 1e-9;
      const near = own.filter((f) => Math.abs(f.t - t) <= reach);
      // Segments sharing a boundary would put two waypoints at one instant.
      if (waypoints.length && t - start <= waypoints.at(-1).t) continue;
      near.forEach((f) => used.add(f));
      const place = near[0].at ? waypointAt(near, base, t) : { at: FLIGHT_ORIGIN, heading: 0 };
      const body = place.body && rounded(place.body, 1);
      const tilted = body && Object.keys(body).some((axis) => Math.abs(body[axis] - base.body[axis]) >= 1);
      const tune = { ...anglesAt(own, posed, base, t), ...(tilted && { body }) };
      const limit = { radius: GLASS, minY: flightLimit(applyOverrides(base, tune)).minY, maxY: Infinity };
      waypoints.push({
        t: round(t - start, 0.001),
        at: behindGlass(rounded(place.at, 0.01), limit, door), // rounded first: rounding the limit could step over it
        poseId: segment.label,
        heading: round(place.heading, 1),
        tune,
      });
    }
  }
  return {
    id: `tor-wideo-${id}`,
    label: `Tor z filmu ${id}`,
    waypoints,
    meta: metaOf([...used], id, { ...source, t: [start, segments.at(-1).to], labels: segments.map((s) => s.label) }),
  };
}

/** The middle of the points surely seen: where a fixed camera is turned to before the frame is fitted. */
const middleOf = (kps) => {
  const sure = kps.filter((p) => p[2] >= 0.3);
  const of = sure.length ? sure : kps;
  return [0, 1].map((k) => of.reduce((sum, p) => sum + p[k], 0) / of.length);
};

/** How a standing figure is turned to lie as this torso does (`points` of join.mjs, in the tunnel); null without one. */
export function torsoTurn(points) {
  if ([5, 6, 11, 12].some((i) => !points[i])) return null;
  const at = (i) => new THREE.Vector3(...points[i]);
  const up = at(5).add(at(6)).sub(at(11)).sub(at(12));
  // Shoulders and hips count alike, whatever their width: a twisted torso is turned halfway between them.
  const left = at(5).sub(at(6)).normalize().add(at(11).sub(at(12)).normalize());
  const front = left.clone().cross(up);
  if (front.length() < 0.05) return null;
  up.normalize();
  front.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(front), up, front));
}

/**
 * A frame whose points are known in the tunnel (join.mjs), as the camera turned to its hips draws them: pixels, how far
 * every point lies towards the camera from the hips in the rig's metres (`size` = the flyer's height over the rig's),
 * `away`, how far ahead of the camera the hips are, and `torso`, how he is turned in front of it (`torsoTurn`).
 * Null when the hips are not known.
 */
export function inSpace({ points, ...frame }, view, size) {
  if (!points?.[11] || !points[12]) return null;
  const hips = new THREE.Vector3(...points[11]).add(new THREE.Vector3(...points[12])).divideScalar(2);
  const pixel = view.toPicture(hips);
  if (!pixel) return null;
  const aim = view.towards(pixel);
  const away = aim.place(hips)[2];
  const placed = points.map((p) => p && aim.place(new THREE.Vector3(...p)));
  const torso = torsoTurn(points)?.premultiply(aim.turn.clone().invert());
  return { ...frame, aim, away, ...(torso && { torso }), kps: placed.map((p, i) => (p ? [p[0], p[1], points[i][3]] : [0, 0, 0])), depth: placed.map((p) => p && (away - p[2]) / size) };
}

/** One Pose per label: segments with the same label are pooled, their span runs first to last. */
export function mergeLabels(segments) {
  const byLabel = new Map();
  for (const { from, to, label } of segments) {
    const seen = byLabel.get(label);
    byLabel.set(label, seen ? { from: Math.min(seen.from, from), to: Math.max(seen.to, to), label } : { from, to, label });
  }
  return [...byLabel.values()];
}

/** In film order, whatever order they were marked in: the Track's time runs from the first segment on. */
export function parseSegments(text) {
  return text
    .split(',')
    .map((part) => {
      const [range, label] = part.split(':');
      const [from, to] = range.split('-').map(Number);
      return { from, to, label };
    })
    .sort((a, b) => a.from - b.from);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      poses: { type: 'string' },
      segments: { type: 'string' },
      every: { type: 'string', default: '0.1' },
      'min-score': { type: 'string', default: '0.5' },
      drift: { type: 'string' },
      'camera-distance': { type: 'string', default: String(FILM_CAMERA.distance) },
      camera: { type: 'string' },
      height: { type: 'string' },
      'track-only': { type: 'boolean', default: false },
      simple: { type: 'boolean', default: false },
      within: { type: 'string', default: '1' }, // --simple keeps this much nearer to the film than WITHIN
      door: { type: 'boolean', default: false }, // the flight begins in the doorway (entrance.mjs)
      id: { type: 'string' },
      'out-dir': { type: 'string', default: 'work' },
    },
  });
  const keypoints = JSON.parse(readFileSync(positionals[0], 'utf8'));
  const catalog = new Map(JSON.parse(readFileSync(values.poses, 'utf8')).map((p) => [p.id, definePose(p)]));
  const segments = parseSegments(values.segments);
  const id = values.id ?? keypoints.video;
  const distance = Number(values['camera-distance']);
  const minScore = Number(values['min-score']);
  const height = Number(values.height ?? keypoints.stature ?? FLYER_HEIGHT);
  if (!(distance > 0 && Number.isFinite(distance))) {
    throw new Error(`--camera-distance must be a positive number of metres, got ${values['camera-distance']}`);
  }
  if (!(height > 1 && height < 2.5)) throw new Error(`--height is the flyer's height in metres, got ${values.height}`);
  for (const s of segments) if (!catalog.has(s.label)) throw new Error(`no pose "${s.label}" in ${values.poses}`);
  const beside = positionals[0].replace(/\.keypoints\.json$/, '.camera.json');
  // The studio's job folder names it keypoints.json with no id: no camera file is taken by itself there.
  const read = values.camera || (beside !== positionals[0] && existsSync(beside)) ? JSON.parse(readFileSync(values.camera ?? beside, 'utf8')) : null;
  // A camera measured once knows the whole film; camera.py's file says what a film's own camera did frame by frame.
  const fixed = isFixed(read) ? cameraFor(checkCamera(read), keypoints) : null;
  const film = fixed ? null : read;
  const view = fixed && viewOf(fixed);
  const source = fixed ? { video: keypoints.video, camera: fixed.id } : undefined;
  const filmed = new Map(film?.frames.map((f) => [f.i, f]));
  // Beside the keypoints: work/<id>.body3d.json, or body3d.json in the studio's job folder.
  const bodyFile = positionals[0].replace(/keypoints\.json$/, 'body3d.json');
  const measured = bodyFile !== positionals[0] && existsSync(bodyFile) ? JSON.parse(readFileSync(bodyFile, 'utf8')).frames.filter((f) => f.spine) : [];
  const loners = samLoners(measured.sort((a, b) => a.t - b.t));
  const body = new Map(measured.filter((f) => !loners.has(f.i)).map((f) => [f.i, f]));
  if (loners.size) console.log(`SAM turned the body round alone in ${loners.size} frame(s): left out`);

  const frames = [];
  for (const segment of segments) {
    const base = catalog.get(segment.label);
    const joined = view && keypoints.frames.some((f) => f.points);
    const found = inSegment(keypoints.frames, segment).filter((f) => (joined ? f.points : f.kps) && f.score >= Math.min(TRACK_MIN_SCORE, minScore));
    const seen = joined ? found.map((f) => inSpace(f, view, height / FLYER_HEIGHT)).filter(Boolean) : found
      .filter((f) => !upsideDown(f.kps, body.get(f.i)?.spine))
      .map((f) => {
        const { depth, spine, side } = body.get(f.i) ?? {};
        const aim = view?.towards(middleOf(f.kps));
        const kps = aim ? f.kps.map(([x, y, c]) => [...aim.see([x, y]), c]) : f.kps;
        return { ...f, kps, aim, depth: aim && depth ? aim.depth(f.kps, depth) : depth, bend: spine && samBend(spine, side) };
      });
    // Where the cameras' lines of sight cross, left is left: there is no mirror image to choose from (join.mjs settled it).
    const fits = fitSequence({ base, frames: seen, distance, focal: fixed?.focal ?? film?.focal ?? undefined, ...(joined && { mirror: false }), ...(values.drift && { drift: Number(values.drift) }) });
    seen.forEach((f, k) => {
      // A frame with too few verticals (`up` null) still belongs to its shot.
      const { up, share, shot } = filmed.get(f.i) ?? {};
      frames.push({
        t: f.t,
        i: f.i,
        label: segment.label,
        score: f.score,
        ...(shot !== undefined && { up, share, shot }),
        ...fits[k],
        // The rig's points back where the film shows them (report.py draws them there).
        ...(f.aim && { look: f.aim.turn.toArray(), projected: fits[k].projected.map((p) => p && f.aim.film(p)) }),
        ...(f.away && { away: f.away }),
      });
    });
    const dropped = found.length - seen.length;
    console.log(`${segment.label} ${segment.from}-${segment.to} s: ${inSegment(frames, segment).length} frames fitted${dropped ? `, ${dropped} ${joined ? 'without hips' : 'drawn the other way up than SAM'} left out` : ''}`);
  }
  if (!frames.length) throw new Error(`no fitted frames in ${segments[0].from}-${segments.at(-1).to} s (${segments[0].label})`);
  flightPath(frames, { distance, film, camera: fixed, size: height / FLYER_HEIGHT }).forEach((place, k) => Object.assign(frames[k], place));

  const labels = values['track-only'] ? [] : mergeLabels(segments);
  const poses = labels.map((segment) =>
    draftPose({ frames: frames.filter((f) => f.label === segment.label && f.score >= minScore), segment, base: catalog.get(segment.label), id, source })
  );
  const poseOf = (label) => catalog.get(label);
  const full = defineClip(draftClip({ frames: withoutStrays(frames), segments, every: Number(values.every), id, poseOf, source, door: values.door }));
  const { clip, off } = values.simple ? simplify(full, poseOf, Object.fromEntries(Object.entries(WITHIN).map(([what, off]) => [what, off * Number(values.within)]))) : { clip: full };
  const outPoses = join(values['out-dir'], `${id}.poses.json`);
  if (poses.length) writeFileSync(outPoses, JSON.stringify(poses.map((p) => ({ ...poseToJSON(definePose(p)) })), null, 1));
  const byFrame = new Map(keypoints.frames.map((f) => [f.i, f.kps]));
  const settled = film && settleCamera(withoutStrays(frames).map((f) => ({ ...f, kps: byFrame.get(f.i) })), { clip, poseOf, film, start: segments[0].from });
  const eye = fixed ? fixedEye(fixed) : film && eyeTrack(settled, film, segments[0].from);
  writeFileSync(join(values['out-dir'], `${id}.clips.json`), JSON.stringify([{ ...clipToJSON(clip), ...(eye && { eye }) }], null, 1));
  writeFileSync(join(values['out-dir'], `${id}.fits.json`), JSON.stringify(frames));
  const parts = off ? ` of ${full.waypoints.length}, at most ${(100 * off.place).toFixed(0)} cm and ${off.turn.toFixed(0)}° from them, hands and feet ${(100 * off.limb).toFixed(0)} cm` : '';
  console.log(`${poses.length ? `${outPoses}, ` : ''}${id}.clips.json (${clip.waypoints.length} waypoints${parts}), ${id}.fits.json`);

  for (const [k, pose] of poses.entries()) {
    const base = catalog.get(labels[k].label);
    console.log(`\n${pose.name}  (${pose.meta.source.frames} frames, residual ${pose.meta.residual_px} px)`);
    console.log('control                         side    base   draft      Δ  confidence');
    for (const c of TUNABLE.filter((c) => c.group)) {
      for (const side of c.sided ? ['left', 'right'] : [null]) {
        const delta = readAngle(pose, c, side) - readAngle(base, c, side);
        if (Math.abs(delta) < 1) continue;
        const conf = pose.meta.confidence[confidenceKey(c.group, side)];
        console.log(
          `${c.label.padEnd(32)}${(side ?? '').padEnd(6)}${readAngle(base, c, side).toFixed(0).padStart(6)}` +
            `${readAngle(pose, c, side).toFixed(0).padStart(8)}${delta.toFixed(0).padStart(7)}  ${conf?.toFixed(2) ?? ''}`
        );
      }
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
