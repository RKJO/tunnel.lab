import { definePose } from '../poses/schema.js';
import { applyOverrides } from '../poses/tunable.js';
import { defineClip } from '../anim/clip.js';

/**
 * Analysis from tools/pose-from-video/draft.mjs as spans of the film's time. Two files come out of it:
 * the drafted Poses (`<id>.poses.json`, one per labelled segment, `meta.source.t` = [from, to] in the
 * film) and the drafted Track (`<id>.clips.json`, a waypoint every 0.5 s, film time = `meta.source.t[0]`
 * + waypoint time). `poseOf(slug)` gives the catalogue Pose the analysis started from. Errors carry a
 * Polish message the tab shows as is.
 */
export function readAnalysis(data, poseOf) {
  const items = Array.isArray(data) ? data : [data];
  if (!items.length || items.some((x) => !x || typeof x !== 'object')) {
    throw new Error('To nie jest analiza z draft.mjs (Tor albo lista Pozycji).');
  }
  const clips = items.filter((x) => x.waypoints).length;
  if (clips && clips < items.length) throw new Error('Plik ma mieszankę: wczytaj jeden Tor albo same Pozycje.');
  if (clips > 1) throw new Error(`Plik ma ${clips} Tory — wczytaj jeden Tor naraz.`);
  const need = (slug) => {
    const pose = poseOf(slug);
    if (!pose) throw new Error(`W bibliotece nie ma Pozycji „${slug}”, od której liczono analizę.`);
    return pose;
  };

  if (items[0].waypoints) {
    const clip = defineClip(items[0]);
    const [offset = 0, end] = clip.meta?.source?.t ?? [];
    const confidence = clip.meta?.confidence ?? {};
    return clip.waypoints.map((w, i) => {
      const base = need(w.poseId);
      const to = clip.waypoints[i + 1] ? offset + clip.waypoints[i + 1].t : (end ?? offset + w.t + 0.5);
      return { from: offset + w.t, to, label: w.poseId, base, pose: applyOverrides(base, w.tune ?? {}), confidence };
    });
  }

  return items.map((raw) => {
    const pose = definePose(raw);
    const { t: [from, to] = [0, Infinity], label } = pose.meta?.source ?? {};
    if (!label) throw new Error(`Szkic „${pose.name ?? pose.id}” nie ma etykiety odcinka (meta.source.label).`);
    return { from, to, label, base: need(label), pose, confidence: pose.meta?.confidence ?? {} };
  });
}

/**
 * The drafted Track itself and the film time its clock starts at, or `null` for drafted Poses: the avatar
 * flies it beside the film, at the film's time. `eye` is the film's camera through the Track's time when the
 * draft measured it (`src/scene/filmEye.js`), else null; it stays with the film and is not part of the Track.
 */
export function trackOf(data) {
  const item = Array.isArray(data) ? data[0] : data;
  if (!item?.waypoints) return null;
  const { eye, ...clip } = item;
  return { clip: defineClip(clip), offset: clip.meta?.source?.t?.[0] ?? 0, eye: eye?.keys?.length ? eye : null };
}

/** Two Tracks of the same piece of the same film: the draft as it came and the one corrected in the editor. */
export function sameFlight(a, b) {
  const [x, y] = [a?.meta?.source, b?.meta?.source];
  return Boolean(x?.video) && x.video === y?.video && x.t?.[0] === y.t?.[0];
}

/**
 * The Track from a film cut where its Pose changes, one piece per labelled segment, each starting at 0: the steps
 * of a Sequence saved from the film. A piece ends on the next one's first waypoint, so the steps join where the
 * film does. A piece's draft meta keeps the film seconds and the label it covers.
 */
export function segmentsOf(clip) {
  const runs = [];
  for (const w of clip.waypoints) {
    if (runs.at(-1)?.[0].poseId === w.poseId) runs.at(-1).push(w);
    else {
      runs.at(-1)?.push(w);
      runs.push([w]);
    }
  }
  const start = clip.meta?.source?.t?.[0] ?? 0;
  return runs.map((run, k) => {
    const [from, to] = [run[0].t, run.at(-1).t];
    const meta = clip.meta && { ...clip.meta, source: { ...clip.meta.source, t: [start + from, start + to], labels: [run[0].poseId] } };
    const waypoints = run.map((w) => ({ ...w, t: Math.round((w.t - from) * 1000) / 1000 }));
    return defineClip({ ...clip, id: `${clip.id}-${k + 1}`, waypoints, ...(meta && { meta }) });
  });
}

/** The span playing at film time `t`, or `null` outside the analysed part of the film. */
export const spanAt = (spans, t) => spans.find((s) => t >= s.from && t < s.to) ?? null;
