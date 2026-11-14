import { useCallback, useEffect, useRef, useState } from 'react';
import { useVideoAnalysis } from '../ui/VideoTab.jsx';

const HELPER = '/local/video/films';
const BUSY = ['download', 'upload', 'queued', 'detect', 'camera', 'fit'];
// Szkic szybki już jest, pomocnik liczy dokładny (godziny): pytamy dalej, ale strona nie jest zajęta.
const WATCHED = [...BUSY, 'body3d'];
const AS_JSON = { 'Content-Type': 'application/json' };

/** Zapytanie do pomocnika; odmowa i błąd przychodzą z polskim opisem w `error`. */
async function helper(path, init) {
  const res = await fetch(`${HELPER}${path}`, init).catch(() => {
    throw new Error('Pomocnik nie odpowiada. Czy `npm run wideo` nadal działa?');
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Pomocnik wideo odpowiedział ${res.status}.`);
  return body;
}

/**
 * Film i szkic w aplikacji „Wideo”: wspólny stan filmu i analizy (`useVideoAnalysis`) plus pomocnik lokalny
 * `tools/pose-from-video/studio.mjs` (link albo plik, odcinki „od–do” z Pozycją, „Zrób szkic”). Jeden film
 * naraz, jak pomocnik; kolejka przyjdzie ze zleceniami na dysku.
 */
export function useLocalFilm(poseOf, player) {
  const video = useVideoAnalysis(poseOf, player);
  const { setFilm, load, clearAnalysis, time, openFilm: openBase } = video;
  // Praca pomocnika nad filmem: { id, state, progress, error }. Film z dysku trafia do niego dopiero przy
  // pierwszym szkicu (`source`), więc samo otwarcie pliku niczego nie uruchamia.
  const [job, setJob] = useState(null);
  const source = useRef(null);
  // Który film z kolei: odpowiedź pomocnika na temat poprzedniego (pobieranie, wysyłka pliku, pytanie o stan)
  // nie może już niczego podmienić. Rośnie przy każdym nowym filmie.
  const turn = useRef(0);
  const shown = useRef(null); // `n` szkicu na scenie: ten sam nie wczytuje się co sekundę od nowa
  const [segments, setSegments] = useState([]); // { from, to, label } w sekundach filmu

  const showDraft = useCallback(
    (draft, as) => {
      const track = as === 'track';
      load(`${draft.n}|${as}`, track ? 'Tor z odcinków' : 'Pozycje z odcinków', () => (track ? [draft.clip] : draft.poses), { draft, as });
    },
    [load]
  );
  // Szkic należy do swojego filmu: nowy film zaczyna bez odcinków i bez szkicu.
  const openFilm = useCallback(
    (file) => {
      openBase(file);
      source.current = file;
      turn.current += 1;
      setJob(null);
      setSegments([]);
      clearAnalysis();
    },
    [openBase, clearAnalysis]
  );
  const openLink = useCallback(
    async (url) => {
      // Poprzedni film schodzi od razu: nowy stanie na początku, a stary nie przestawia już czasu.
      source.current = null;
      const mine = ++turn.current;
      time.current = 0;
      setFilm(null);
      setSegments([]);
      clearAnalysis();
      setJob({ state: 'download' });
      try {
        const { id } = await helper('', { method: 'POST', headers: AS_JSON, body: JSON.stringify({ url }) });
        if (turn.current === mine) setJob({ id, state: 'download' });
      } catch (err) {
        if (turn.current === mine) setJob({ state: 'error', error: err.message });
      }
    },
    [time, setFilm, clearAnalysis]
  );
  const makeDraft = useCallback(async () => {
    const mine = turn.current;
    let sent = job?.id;
    shown.current = null;
    setJob((j) => ({ ...j, state: sent ? 'detect' : 'upload', progress: 0, error: undefined }));
    try {
      // Film z dysku: pomocnik dostaje go teraz, raz; przy kolejnym szkicu ma już i plik, i wykryte sekundy.
      sent ??= (await helper(`?name=${encodeURIComponent(source.current.name)}`, { method: 'PUT', body: source.current })).id;
      if (turn.current !== mine) return;
      // Pozycje odcinków pomocnik bierze z własnej kopii katalogu.
      const next = await helper(`/${sent}/draft`, { method: 'POST', headers: AS_JSON, body: JSON.stringify({ segments }) });
      if (turn.current === mine) setJob({ id: sent, ...next });
    } catch (err) {
      if (turn.current === mine) setJob((j) => ({ ...j, id: sent, state: 'error', error: err.message }));
    }
  }, [job, segments]);

  // Dopóki pomocnik pracuje, pytamy go co sekundę. Pobrany film staje obok awatara, szkic idzie na scenę:
  // najpierw szybki, potem dokładny w jego miejsce.
  const busy = Boolean(job?.id) && WATCHED.includes(job.state);
  const id = job?.id;
  useEffect(() => {
    if (!busy) return undefined;
    const mine = turn.current;
    const timer = setInterval(async () => {
      try {
        const next = await helper(`/${id}`);
        if (turn.current !== mine) return;
        setJob({ id, ...next });
        if (next.film && !source.current) {
          setFilm((f) => (f?.url === next.film ? f : { url: next.film, name: `${next.name}.mp4` }));
        }
        if (next.draft && next.draft.n !== shown.current) {
          shown.current = next.draft.n;
          showDraft(next.draft, 'pose');
        }
      } catch (err) {
        if (turn.current === mine) setJob({ id, state: 'error', error: err.message });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, id, setFilm, showDraft]);

  return { ...video, openFilm, job, busy: BUSY.includes(job?.state), segments, setSegments, openLink, makeDraft, showDraft };
}
