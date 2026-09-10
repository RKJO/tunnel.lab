import { definePose } from './schema.js';
import { poseToSource } from './tunable.js';

/**
 * Pozycje ułożone w przeglądarce i zapisane pod nazwą.
 *
 * Instruktor układa ciało suwakami, nazywa ("Sit fly", "Back fly", "Forward")
 * i zapisuje. Trzymamy to w localStorage, żeby praca przetrwała odświeżenie —
 * ale to jest brudnopis, nie źródło prawdy. Docelowo pozycja ma trafić do
 * pliku w `poses/<kategoria>/`, i po to jest eksport.
 *
 * localStorage bywa niedostępny (tryb prywatny, zablokowane dane witryny),
 * więc każdy odczyt i zapis jest w try/catch, a brak zapisu nie może wywrócić
 * aplikacji.
 */
const KEY = 'tunnel-lab-chamber.poses.v1';

export const CATEGORIES = ['belly', 'back', 'sit', 'head-down', 'dynamic'];

export function loadCustomPoses() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // definePose waliduje: uszkodzony wpis wypada, reszta zostaje.
    return parsed.flatMap((p) => {
      try {
        return [definePose({ ...p, custom: true })];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

function persist(poses) {
  try {
    localStorage.setItem(KEY, JSON.stringify(poses.map(({ custom, ...p }) => p)));
    return true;
  } catch {
    return false;
  }
}

/** Dopisuje lub nadpisuje pozycję o tym samym id. Zwraca nową listę. */
export function saveCustomPose(existing, { name, category, pose }) {
  const id = `custom-${slug(name)}`;
  const record = definePose({
    id,
    name,
    category,
    body: { ...pose.body },
    joints: cloneJoints(pose.joints),
    cues: pose.cues ?? [],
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

/**
 * Głęboka kopia stawów RAZEM z nadpisaniami stron.
 *
 * Wcześniej `left`/`right` były tu wycinane, bo wchodziły tam drgania
 * z windIdle. Drgania są teraz doliczane osobno i nie dotykają rekordu pozy,
 * więc asymetria jest wyłącznie tym, co ustawił instruktor — i musi się
 * zapisać, inaczej nie da się zapisać żadnego turnu ani side slide'u.
 */
function cloneJoints(joints) {
  const out = {};
  for (const [group, angles] of Object.entries(joints)) {
    out[group] =
      group === 'left' || group === 'right' ? cloneJoints(angles) : { ...angles };
  }
  return out;
}

const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'poza';

const camel = (s) => {
  const parts = slug(s).split('-');
  return parts[0] + parts.slice(1).map((p) => p[0].toUpperCase() + p.slice(1)).join('');
};
