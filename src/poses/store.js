import { definePose, poseToJSON } from './schema.js';
import { poseToSource } from './tunable.js';
import { read, write, slug } from '../data/store.js';

/**
 * Pozycje ułożone w przeglądarce i zapisane pod nazwą.
 *
 * Instruktor układa ciało suwakami, nazywa ("Sit fly", "Back fly", "Forward")
 * i zapisuje. Trzymamy to w localStorage, żeby praca przetrwała odświeżenie —
 * ale to jest brudnopis, nie źródło prawdy. Docelowo pozycja ma trafić do bazy
 * przez `src/data/repo.js`; eksport do pliku zostaje jako droga do repo.
 */
const KEY = 'tunnel-lab-chamber.poses.v1';

export function loadCustomPoses() {
  const parsed = read(KEY, []);
  if (!Array.isArray(parsed)) return [];
  // definePose waliduje: uszkodzony wpis wypada, reszta zostaje.
  return parsed.flatMap((p) => {
    try {
      return [definePose({ ...p, custom: true })];
    } catch {
      return [];
    }
  });
}

const persist = (poses) => write(KEY, poses.map(poseToJSON));

/**
 * Dopisuje lub nadpisuje pozycję o tym samym id. Zwraca nową listę.
 *
 * `poseToJSON` kopiuje stawy RAZEM z nadpisaniami stron. Wcześniej `left`/`right`
 * były tu wycinane, bo wchodziły tam drgania z windIdle. Drgania są teraz
 * doliczane osobno i nie dotykają rekordu pozy, więc asymetria jest wyłącznie
 * tym, co ustawił instruktor — i musi się zapisać, inaczej nie da się zapisać
 * żadnego turnu ani side slide'u.
 */
export function saveCustomPose(existing, { name, category, pose }) {
  const id = `custom-${slug(name)}`;
  const record = definePose({
    ...poseToJSON({ ...pose, id, name, category }),
    custom: true,
  });

  const next = [...existing.filter((p) => p.id !== id), record];
  persist(next);
  return { poses: next, id };
}

export function deleteCustomPose(existing, id) {
  const next = existing.filter((p) => p.id !== id);
  persist(next);
  return next;
}

/** Gotowa treść pliku do wklejenia w poses/<kategoria>/<nazwa>.js */
export function exportPoseSource(pose) {
  return [
    "import { definePose } from '../schema.js';",
    '',
    `export const ${camel(pose.name)} = definePose({`,
    `  id: '${pose.id.replace(/^custom-/, '')}',`,
    `  name: '${pose.name.replace(/'/g, "\\'")}',`,
    `  category: '${pose.category}',`,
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
