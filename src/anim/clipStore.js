import { defineClip, clipToJSON } from './clip.js';
import { read, write, slug } from '../data/store.js';

/**
 * Tory zapisane pod nazwą.
 *
 * Bez tego ułożony carving żył wyłącznie w historii edycji: zamknięcie karty
 * kasowało pracę, a wrócić do wczorajszego toru nie było jak. Odpowiednik
 * `poses/store.js` dla drugiej encji — ta sama droga, ten sam brudnopis,
 * docelowo ten sam backend.
 */
const KEY = 'tunnel-lab-chamber.clips.v1';

export function loadClips() {
  const parsed = read(KEY, []);
  if (!Array.isArray(parsed)) return [];
  // defineClip waliduje: uszkodzony tor wypada, reszta zostaje.
  return parsed.flatMap((c) => {
    try {
      return [defineClip(c)];
    } catch {
      return [];
    }
  });
}

const persist = (clips) => write(KEY, clips.map(clipToJSON));

/** Dopisuje lub nadpisuje tor o tym samym id. Zwraca nową listę i id zapisu. */
export function saveClip(existing, { name, clip }) {
  const id = `custom-${slug(name)}`;
  const record = defineClip({ ...clipToJSON(clip), id, label: name });

  const next = [...existing.filter((c) => c.id !== id), record];
  persist(next);
  return { clips: next, id };
}

export function deleteClip(existing, id) {
  const next = existing.filter((c) => c.id !== id);
  persist(next);
  return next;
}
