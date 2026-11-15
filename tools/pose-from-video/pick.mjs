/**
 * The flyer the user clicked on the film, followed through all frames of keypoints.json. detect.py lists in
 * each frame everyone surely seen in the chamber (`persons`); a film always gives one flyer, so the click picks
 * him and his track replaces the largest-person choice of detect.py.
 */
const JUMP = 0.25; // body diagonals the hips may move between two frames however close: detector jitter
const SPEED = 3; // body diagonals per second on top: a fast move in the tunnel, and the reach after a gap

const hips = (kps) => [(kps[11][0] + kps[12][0]) / 2, (kps[11][1] + kps[12][1]) / 2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function box(kps) {
  const xs = kps.map((p) => p[0]);
  const ys = kps.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function sighting(p, t) {
  const [x0, y0, x1, y1] = box(p.kps);
  return { at: hips(p.kps), size: Math.hypot(x1 - x0, y1 - y0), t };
}

function withPerson(frame, p) {
  const { z: _z, ...rest } = frame;
  if (!p) return { ...rest, kps: null, score: 0, rot: null };
  return { ...rest, kps: p.kps, score: p.score, rot: p.rot, ...(p.z ? { z: p.z } : {}) };
}

/** focus {t, x, y} in seconds and film pixels, or null: frames unchanged. Pure: returns new frames. */
export function pickFlyer(frames, focus) {
  const seen = frames.map((f, k) => k).filter((k) => frames[k].persons?.length);
  if (!focus || !seen.length) return frames;
  const start = seen.reduce((a, k) => (Math.abs(frames[k].t - focus.t) < Math.abs(frames[a].t - focus.t) ? k : a));
  const click = [focus.x, focus.y];
  const inside = (p) => {
    const [x0, y0, x1, y1] = box(p.kps);
    return x0 <= focus.x && focus.x <= x1 && y0 <= focus.y && focus.y <= y1 ? 0 : 1;
  };
  const first = [...frames[start].persons].sort((a, b) =>
    inside(a) - inside(b) || dist(hips(a.kps), click) - dist(hips(b.kps), click))[0];

  const out = frames.slice();
  out[start] = withPerson(frames[start], first);
  for (const dir of [1, -1]) {
    let last = sighting(first, frames[start].t);
    for (let k = start + dir; k >= 0 && k < frames.length; k += dir) {
      const f = frames[k];
      if (!f.persons) continue;
      // ponytail: nearest hips to the last sure sighting, the reach growing with the gap. Two flyers docked
      // or swapping places within ~half a body, or a coach nearer than the flyer when he comes back after a
      // long occlusion, swap identity; add appearance (box size, colours) or a Kalman filter if that happens.
      const reach = last.size * (JUMP + SPEED * Math.abs(f.t - last.t));
      const near = f.persons
        .map((p) => [dist(hips(p.kps), last.at), p])
        .filter(([d]) => d <= reach)
        .sort((a, b) => a[0] - b[0])[0]?.[1];
      out[k] = withPerson(f, near);
      if (near) last = sighting(near, f.t);
    }
  }
  return out;
}
