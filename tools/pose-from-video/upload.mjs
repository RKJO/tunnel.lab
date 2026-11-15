/**
 * A finished draft goes to production with the tool account's key, as unpublished records (the server keeps
 * anything saved with a key a draft). Posts only: an upload never changes or deletes a record already there.
 */
import { defineClip, clipToJSON } from '../../src/anim/clip.js';
import { formationToJSON } from '../../src/anim/formation.js';
import { sequenceToJSON } from '../../src/anim/sequence.js';
import { saveFilmFlight } from '../../src/data/filmSave.js';
import { Refused } from './pipeline.mjs';
import { RemoteError } from './remote.mjs';

export const ADMIN_KEY =
  'Klucz należy do konta z uprawnieniami admina. Załóż w adminie zwykłe konto instruktora dla narzędzia i wklej jego klucz.';

/**
 * `name`, or `name · 2`, `· 3`… : the first name none of the account's records uses, alone or as the start of a
 * step's label. The server saves a record under a name its author already has over that record, so a free name
 * is what keeps an upload from overwriting anything.
 */
export function freeName(name, taken) {
  const used = (n) => taken.some((label) => label === n || label.startsWith(`${n} · `));
  if (!used(name)) return name;
  let k = 2;
  while (used(`${name} · ${k}`)) k += 1;
  return `${name} · ${k}`;
}

/** Why an upload failed, in words for the page. */
export function uploadError(err) {
  if (err instanceof Refused) return err.message;
  if (err instanceof RemoteError) {
    if (err.status === 401 || err.status === 403) return 'Produkcja nie przyjęła klucza: sprawdź WIDEO_API_TOKEN.';
    return `Produkcja odrzuciła zapis (${err.status}): ${err.detail}`;
  }
  if (err?.name === 'TimeoutError' || (err instanceof TypeError && err.message === 'fetch failed')) {
    return 'Produkcja nie odpowiada. Szkic czeka tutaj, spróbuj ponownie.';
  }
  return `Wgrywanie się nie udało (${err?.message ?? err}).`;
}

/**
 * Posts the draft `clip` (its JSON) as `as` (track, figure, sequence) under `name` or the next free name.
 * Returns `{ text, saved: [{ kind, slug, label }] }`; a failure throws with `err.saved`, what went up before it.
 */
export async function uploadDraft({ as, name, film }, clip, { remote, poseName }) {
  const me = await remote.get('/me/');
  if (!me?.authenticated) throw new Refused('Produkcja nie przyjęła klucza: sprawdź WIDEO_API_TOKEN.');
  if (me.role !== 'instructor') throw new Refused(ADMIN_KEY);

  const lists = await Promise.all(['/clips/', '/formations/', '/sequences/'].map((path) => remote.get(path)));
  const label = freeName(name, lists.flat().filter((r) => r.mine).map((r) => r.label));
  const save = (path, l, data) => remote.post(path, { label: l, data }).then((record) => record.slug);
  const slugs = (saved) => saved.map(({ kind, id, label: l }) => ({ kind, slug: id, label: l }));
  try {
    const result = await saveFilmFlight(as, defineClip(clip), label, {
      saveTrack: ({ name: l, clip: c }) => save('/clips/', l, clipToJSON({ ...c, id: 'nowy' })),
      saveFormation: ({ name: l, ...f }) => save('/formations/', l, formationToJSON({ id: 'nowa', ...f })),
      saveSequence: ({ name: l, ...s }) => save('/sequences/', l, sequenceToJSON({ id: 'nowa', ...s })),
      poseName,
      meta: { film },
    });
    return { text: result.text, saved: slugs(result.saved) };
  } catch (err) {
    err.saved = slugs(err.saved ?? []);
    throw err;
  }
}
