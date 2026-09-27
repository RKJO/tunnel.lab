import { poseToSource } from './tunable.js';
import { slug } from '../data/store.js';
import { orientationOf } from './schema.js';

/**
 * Eksport pozycji ułożonej w przeglądarce do pliku źródłowego.
 *
 * Instruktor układa ciało suwakami i nazywa ("Sit fly", "Back fly", "Forward").
 * Zapis samej pozycji idzie dziś przez `src/data/repo.js` (API) — tu zostaje
 * wyłącznie droga "wklej do repo": gotowa treść pliku `poses/<orientacja>/<nazwa>.js`.
 */

/** Gotowa treść pliku do wklejenia w poses/<orientacja>/<nazwa>.js */
export function exportPoseSource(pose) {
  return [
    "import { definePose } from '../schema.js';",
    '',
    `export const ${camel(pose.name)} = definePose({`,
    `  id: '${pose.id.replace(/^custom-/, '')}',`,
    `  name: '${pose.name.replace(/'/g, "\\'")}',`,
    `  orientation: '${orientationOf(pose)}',`,
    '',
    poseToSource(pose),
    '',
    '  cues: [',
    ...(pose.cues ?? []).map((c) => `    '${c.replace(/'/g, "\\'")}',`),
    '  ],',
    '});',
    '',
  ].join('\n');
}

const camel = (s) => {
  const parts = slug(s).split('-');
  return parts[0] + parts.slice(1).map((p) => p[0].toUpperCase() + p.slice(1)).join('');
};
