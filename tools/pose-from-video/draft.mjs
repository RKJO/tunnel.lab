/**
 * Draft Pose and Track from a video: keypoints from detect.py + the owner's labels "time -> catalog pose"
 * -> JSON for `import_poses --draft` and `import_clips --draft`. Nothing here publishes; the owner reviews
 * the sketch in the studio and moves values into the catalog by hand.
 *
 *   node draft.mjs work/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
 *     --segments 7-17:back-neutral,18-29:back-up,30-38:back-down --every 0.5 --out-dir work/
 *
 * `--poses` is a JSON list of pose records (`npm run dump`, or the database's catalog), labels are their ids.
 * Each segment is fitted as one run of frames (`fitSequence`); `--drift` overrides how far a joint may move
 * between frames (0 = every frame alone, as before 2026-11-10). The Track follows the flight (`path.mjs`): the
 * film is taken to be shot from the audience's side, `--camera-distance` metres from the chamber axis.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { definePose, poseToJSON } from '../../src/poses/schema.js';
import { TUNABLE, applyOverrides, readAngle } from '../../src/poses/tunable.js';
import { confidenceKey, fitSequence, median } from './fit.mjs';
import { flightPath, waypointAt } from './path.mjs';
import { clampToChamber, clipToJSON, defineClip, flightLimit } from '../../src/anim/clip.js';
import { FILM_CAMERA, FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';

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

// Below this median confidence a joint keeps its catalog value. On orbit renders with the pose known
// (research 3.8) angles above it are off by more than 30° in 2 % of cases, the ones just below it in 11 %;
// the owner still reviews every value.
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

/** One Pose per labelled segment: the median `tune` of its frames laid over the catalog pose. */
export function draftPose({ frames, segment, base, id }) {
  const used = inSegment(frames, segment);
  if (!used.length) throw new Error(`no fitted frames in ${segment.from}-${segment.to} s (${segment.label})`);
  const meta = metaOf(used, id, { t: [segment.from, segment.to], label: segment.label });
  const { tune, unseen } = gate(settle(medianTree(used.map((f) => f.tune), baseAt(base)), baseAt(base)), meta.confidence);
  return {
    ...applyOverrides(base, tune),
    id: `${base.id}-wideo-${id}`,
    name: `${base.name} (wideo ${id})`,
    meta: { ...meta, unseen },
  };
}

/**
 * The Track: a waypoint every `every` s through each segment, the catalog pose from the label and the median
 * `tune` of the frames within half a step. A joint is followed or left at its catalog value for the whole
 * segment: gated per waypoint it would jump between the two whenever its confidence crossed the line.
 * Frames placed by `flightPath` (`at`, `turn`) put the waypoint where the flyer was and turn it the same way,
 * kept inside the chamber; without them it stays in the chamber axis.
 */
export function draftClip({ frames, segments, every, id, poseOf = () => null }) {
  if (!(every > 0)) throw new Error(`--every must be a positive number of seconds, got ${every}`);
  const start = segments[0].from;
  const waypoints = [];
  const used = new Set();
  for (const segment of segments) {
    // Where segments overlap a frame is fitted once per label; each segment follows its own fits.
    const own = inSegment(frames, segment).filter((f) => (f.label ?? segment.label) === segment.label);
    const confidence = medianTree(own.map((f) => f.confidence), notSeen);
    for (let t = segment.from; t <= segment.to + 1e-9; t += every) {
      let near = own.filter((f) => Math.abs(f.t - t) <= every / 2 + 1e-9);
      if (!near.length && own.length) near = [own.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))];
      if (!near.length) continue;
      // Segments sharing a boundary would put two waypoints at one instant.
      if (waypoints.length && t - start <= waypoints.at(-1).t) continue;
      near.forEach((f) => used.add(f));
      const base = poseOf(segment.label);
      const place = near[0].at ? waypointAt(near, base) : { at: FLIGHT_ORIGIN, heading: 0 };
      const { tune } = gate(
        base ? settle(medianTree(near.map((f) => f.tune), baseAt(base)), baseAt(base)) : medianTree(near.map((f) => f.tune)),
        confidence
      );
      const shaped = place.body ? { ...tune, body: rounded(place.body, 1) } : tune;
      // How near the glass and the net the hips may come depends on how the body lies there.
      const limit = base ? flightLimit(applyOverrides(base, shaped)) : undefined;
      waypoints.push({
        t: round(t - start, 0.001),
        at: clampToChamber(rounded(place.at, 0.01), limit), // rounded first: rounding the limit could step over it
        poseId: segment.label,
        heading: round(place.heading, 1),
        tune: shaped,
      });
    }
  }
  return {
    id: `tor-wideo-${id}`,
    label: `Tor z filmu ${id}`,
    waypoints,
    meta: metaOf([...used], id, { t: [start, segments.at(-1).to], labels: segments.map((s) => s.label) }),
  };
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
      every: { type: 'string', default: '0.5' },
      'min-score': { type: 'string', default: '0.5' },
      drift: { type: 'string' },
      'camera-distance': { type: 'string', default: String(FILM_CAMERA.distance) },
      id: { type: 'string' },
      'out-dir': { type: 'string', default: 'work' },
    },
  });
  const keypoints = JSON.parse(readFileSync(positionals[0], 'utf8'));
  const catalog = new Map(JSON.parse(readFileSync(values.poses, 'utf8')).map((p) => [p.id, definePose(p)]));
  const segments = parseSegments(values.segments);
  const id = values.id ?? keypoints.video;
  const distance = Number(values['camera-distance']);
  if (!(distance > 0 && Number.isFinite(distance))) {
    throw new Error(`--camera-distance must be a positive number of metres, got ${values['camera-distance']}`);
  }
  for (const s of segments) if (!catalog.has(s.label)) throw new Error(`no pose "${s.label}" in ${values.poses}`);

  const frames = [];
  for (const segment of segments) {
    const base = catalog.get(segment.label);
    const seen = inSegment(keypoints.frames, segment).filter((f) => f.kps && f.score >= Number(values['min-score']));
    const fits = fitSequence({ base, frames: seen, distance, ...(values.drift && { drift: Number(values.drift) }) });
    seen.forEach((f, k) => frames.push({ t: f.t, i: f.i, label: segment.label, ...fits[k] }));
    console.log(`${segment.label} ${segment.from}-${segment.to} s: ${inSegment(frames, segment).length} frames fitted`);
  }
  flightPath(frames, { distance }).forEach((place, k) => Object.assign(frames[k], place));

  const labels = mergeLabels(segments);
  const poses = labels.map((segment) =>
    draftPose({ frames: frames.filter((f) => f.label === segment.label), segment, base: catalog.get(segment.label), id })
  );
  const poseOf = (label) => catalog.get(label);
  const clip = defineClip(draftClip({ frames, segments, every: Number(values.every), id, poseOf }));
  const outPoses = join(values['out-dir'], `${id}.poses.json`);
  writeFileSync(outPoses, JSON.stringify(poses.map((p) => ({ ...poseToJSON(definePose(p)) })), null, 1));
  writeFileSync(join(values['out-dir'], `${id}.clips.json`), JSON.stringify([clipToJSON(clip)], null, 1));
  writeFileSync(join(values['out-dir'], `${id}.fits.json`), JSON.stringify(frames));
  console.log(`${outPoses}, ${id}.clips.json (${clip.waypoints.length} waypoints), ${id}.fits.json`);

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
