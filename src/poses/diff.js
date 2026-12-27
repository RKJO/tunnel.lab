import { TUNABLE, readAngle } from './tunable.js';

/** Joint group as the video fit sees it: COCO has no spine points, so the three vertebrae are fitted as one. */
const tie = (group) => (group.startsWith('spine') ? 'spine' : group);

/** Key of the per-joint confidence from the video fit (`knee_left`, `spine`, `head`) — tools/pose-from-video. */
export const confidenceKey = (group, side) => (side ? `${tie(group)}_${side}` : tie(group));

/**
 * Joint angles where `pose` differs from `base` by at least 1° (`least`), largest first: the list the Video tab
 * offers to accept into the sliders. Body orientation is not compared, the video fit never changes it.
 */
export function poseDiff(base, pose, { confidence = {}, least = 1 } = {}) {
  const rows = [];
  for (const control of TUNABLE) {
    if (!control.group) continue;
    for (const side of control.sided ? ['left', 'right'] : [null]) {
      const value = readAngle(pose, control, side);
      const delta = value - readAngle(base, control, side);
      if (Math.abs(delta) < least) continue;
      const sure = confidence[confidenceKey(control.group, side)];
      rows.push({ control, side, value, delta, label: control.label, confidence: sure ?? null });
    }
  }
  return rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}
