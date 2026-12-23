import { silhouette } from './silhouette.js';

/** Sylwetka Pozycji w kwadracie; `min` trzyma wspólną skalę (cm), żeby skulony nie był większy od wyprostowanego. */
export function Silhouette({ pose, min = 150 }) {
  const { box, shapes } = silhouette(pose);
  const side = Math.max(box[2] - box[0], box[3] - box[1], min) + 6;
  return (
    <svg
      className="silhouette"
      viewBox={`${(box[0] + box[2] - side) / 2} ${(box[1] + box[3] - side) / 2} ${side} ${side}`}
      aria-hidden="true"
    >
      {shapes.map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill={s.visor ? 'var(--bg-mid)' : `color-mix(in srgb, var(--suit) ${Math.round(45 + 55 * s.shade)}%, var(--bg-mid))`}
        />
      ))}
    </svg>
  );
}
