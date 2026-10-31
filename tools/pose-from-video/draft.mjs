/**
 * Draft Pose and Track from a video: keypoints from detect.py + the owner's labels "time -> catalog pose"
 * -> JSON for `import_poses --draft` and `import_clips --draft`. Nothing here publishes; the owner reviews
 * the sketch in the studio and moves values into the catalog by hand.
 *
 *   node draft.mjs work/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
 *     --segments 7-17:back-neutral,18-29:back-up,30-38:back-down --every 0.5 --out-dir work/
 *
 * `--poses` is a JSON list of pose records (`npm run dump`, or the database's catalog), labels are their ids.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { definePose, poseToJSON } from '../../src/poses/schema.js';
import { TUNABLE, applyOverrides, readAngle } from '../../src/poses/tunable.js';
import { clipToJSON, defineClip } from '../../src/anim/clip.js';
import { FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const round = (v, step = 0.1) => Number((Math.round(v / step) * step).toFixed(3));

/** Median of every numeric leaf across objects of one shape (`{ joints: { left: { knee: { bend } } } }`). */
export function medianTree(trees) {
  const out = {};
  const keys = new Set(trees.flatMap((t) => Object.keys(t ?? {})));
  for (const key of keys) {
    const values = trees.map((t) => t?.[key]).filter((v) => v !== undefined && v !== null);
    out[key] = typeof values[0] === 'number' ? round(median(values), 0.01) : medianTree(values);
  }
  return out;
}

/** Key of `fitPose().confidence`: rig joint per side, the three vertebrae fitted together as `spine`. */
export const confidenceKey = (group, side) => (side ? `${group}_${side}` : group.startsWith('spine') ? 'spine' : group);

// Below this median confidence a joint keeps its catalog value; the closed loop (loop-check.mjs) shows
// single-frame arm angles are unreliable even above it, so the owner still reviews every value.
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
    confidence: medianTree(frames.map((f) => f.confidence)),
    residual_px: round(median(frames.map((f) => f.residualPx))),
  };
}

/** One Pose per labelled segment: the median `tune` of its frames laid over the catalog pose. */
export function draftPose({ frames, segment, base, id }) {
  const used = inSegment(frames, segment);
  if (!used.length) throw new Error(`no fitted frames in ${segment.from}-${segment.to} s (${segment.label})`);
  const meta = metaOf(used, id, { t: [segment.from, segment.to], label: segment.label });
  const { tune, unseen } = gate(medianTree(used.map((f) => f.tune)), meta.confidence);
  return {
    ...applyOverrides(base, tune),
    id: `${base.id}-wideo-${id}`,
    name: `${base.name} (wideo ${id})`,
    meta: { ...meta, unseen },
  };
}

/**
 * The Track: a waypoint every `every` s through each segment, in the chamber axis (the flight path comes in
 * stage 2), the catalog pose from the label and the median `tune` of the frames within half a step.
 */
export function draftClip({ frames, segments, every, id }) {
  const start = segments[0].from;
  const waypoints = [];
  const used = new Set();
  for (const segment of segments) {
    const own = inSegment(frames, segment);
    for (let t = segment.from; t <= segment.to + 1e-9; t += every) {
      let near = own.filter((f) => Math.abs(f.t - t) <= every / 2 + 1e-9);
      if (!near.length && own.length) near = [own.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))];
      if (!near.length) continue;
      near.forEach((f) => used.add(f));
      waypoints.push({
        t: round(t - start, 0.001),
        at: { ...FLIGHT_ORIGIN },
        poseId: segment.label,
        heading: 0,
        tune: gate(medianTree(near.map((f) => f.tune)), medianTree(near.map((f) => f.confidence))).tune,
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

export function parseSegments(text) {
  return text.split(',').map((part) => {
    const [range, label] = part.split(':');
    const [from, to] = range.split('-').map(Number);
    return { from, to, label };
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      poses: { type: 'string' },
      segments: { type: 'string' },
      every: { type: 'string', default: '0.5' },
      'min-score': { type: 'string', default: '0.5' },
      id: { type: 'string' },
      'out-dir': { type: 'string', default: 'work' },
    },
  });
  const keypoints = JSON.parse(readFileSync(positionals[0], 'utf8'));
  const catalog = new Map(JSON.parse(readFileSync(values.poses, 'utf8')).map((p) => [p.id, definePose(p)]));
  const segments = parseSegments(values.segments);
  const id = values.id ?? keypoints.video;
  for (const s of segments) if (!catalog.has(s.label)) throw new Error(`no pose "${s.label}" in ${values.poses}`);

  const { fitPose } = await import('./fit.mjs');
  const frames = [];
  for (const segment of segments) {
    const base = catalog.get(segment.label);
    for (const f of inSegment(keypoints.frames, segment)) {
      if (!f.kps || f.score < Number(values['min-score'])) continue;
      const fit = fitPose({ base, keypoints: f.kps });
      frames.push({ t: f.t, i: f.i, label: segment.label, ...fit });
    }
    console.log(`${segment.label} ${segment.from}-${segment.to} s: ${inSegment(frames, segment).length} frames fitted`);
  }

  const poses = segments.map((segment) =>
    draftPose({ frames: frames.filter((f) => f.label === segment.label), segment, base: catalog.get(segment.label), id })
  );
  const clip = defineClip(draftClip({ frames, segments, every: Number(values.every), id }));
  const outPoses = join(values['out-dir'], `${id}.poses.json`);
  writeFileSync(outPoses, JSON.stringify(poses.map((p) => ({ ...poseToJSON(definePose(p)) })), null, 1));
  writeFileSync(join(values['out-dir'], `${id}.clips.json`), JSON.stringify([clipToJSON(clip)], null, 1));
  writeFileSync(join(values['out-dir'], `${id}.fits.json`), JSON.stringify(frames));
  console.log(`${outPoses}, ${id}.clips.json (${clip.waypoints.length} waypoints), ${id}.fits.json`);

  for (const [k, pose] of poses.entries()) {
    const base = catalog.get(segments[k].label);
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
