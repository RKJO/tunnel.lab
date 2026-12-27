import { useCallback, useEffect, useRef, useState } from 'react';
import { useVideoAnalysis } from '../ui/VideoTab.jsx';

const HELPER = '/local/video/films';
const AS_JSON = { 'Content-Type': 'application/json' };
/** Stany, w których zlecenie czeka w kolejce pomocnika albo się liczy. */
export const WORKING = ['queued', 'detect', 'camera', 'fit', 'body3d'];
/** Jak szkic idzie na produkcję, póki zlecenie nie mówi inaczej: jako Tor, pod nazwą filmu (pusta nazwa). */
const UPLOAD = { as: 'track', name: '' };

/** Zapytanie do pomocnika; odmowa i błąd przychodzą z polskim opisem w `error`. */
async function helper(path, init) {
  // Pytanie bez odpowiedzi (uśpiony komputer) nie może zatrzymać odświeżania kolejki; wgrywanie filmu trwa, ile musi.
  const res = await fetch(`${HELPER}${path}`, init ?? { signal: AbortSignal.timeout(20_000) }).catch(() => {
    throw new Error('Pomocnik nie odpowiada. Czy „npm run wideo” nadal działa?');
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Pomocnik wideo odpowiedział ${res.status}.`);
  return body;
}

/** Powiadomienie przeglądarki o końcu zlecenia, tylko gdy właściciel na nie pozwolił (przycisk w kolejce). */
function notify(job) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const failed = job.state === 'error';
  new Notification(failed ? 'Szkic się nie udał' : 'Szkic gotowy', { body: failed ? `${job.name}: ${job.error}` : job.name });
}

/**
 * Filmy i szkice w aplikacji „Wideo”: wspólny stan filmu i analizy (`useVideoAnalysis`) plus pomocnik lokalny
 * `tools/pose-from-video/studio.mjs`. Kolejka żyje u pomocnika (zlecenia na dysku), strona pyta o nią co sekundę,
 * więc zamknięta i otwarta ponownie pokazuje to samo. Na scenie stoi jedno zlecenie (`openId`) z własnymi
 * ustawieniami: odcinki, wskazany flyer (`focus`, piksele filmu), krok klatek trybu dokładnego (`every`) i wgrywanie
 * (`upload` `{ as, name }`: po ostatnim szkicu pomocnik sam wgrywa go na produkcję, chyba że `as` to none).
 * `ready`: katalog Pozycji już jest (albo wiadomo, że go nie będzie); szkic czyta się z Pozycjami odcinków.
 */
export function useLocalFilm(poseOf, player, ready) {
  const video = useVideoAnalysis(poseOf, player);
  const { exporting } = player; // w trakcie nagrywania rolki nowy szkic czeka: podmieniłby awatara w połowie
  const { setFilm, load, clearAnalysis, time, openFilm: openBase } = video;
  const [jobs, setJobs] = useState([]); // lista pomocnika: kolejka, potem reszta
  const [down, setDown] = useState(null); // dlaczego pomocnik nie oddał listy
  const [openId, setOpenId] = useState(null);
  const [pending, setPending] = useState(null); // prośba w drodze: 'upload' (plik do pomocnika) albo 'draft'
  const [refused, setRefused] = useState(null); // odmowa na „Zrób szkic”
  const [segments, setSegments] = useState([]); // { from, to, label } w sekundach filmu
  const [focus, setFocus] = useState(null); // { t, x, y }: flyer kliknięty na filmie
  const [every, setEvery] = useState(null); // null: krok domyślny pomocnika (każda klatka)
  const [upload, setUpload] = useState(UPLOAD);
  const [picking, setPicking] = useState(false); // tryb „Wskaż flyera”
  const [frames, setFrames] = useState(null); // [{ t, kps }]: kogo szkic śledzi, z `keypoints.json` zlecenia
  // Film z dysku trafia do pomocnika dopiero przy pierwszym szkicu, więc samo otwarcie pliku niczego nie uruchamia.
  const source = useRef(null);
  const opened = useRef(null); // `openId` dla odpowiedzi, które przychodzą po czasie
  // Który film z kolei stoi na scenie: odpowiedź na temat poprzedniego nie może już niczego podmienić.
  const turn = useRef(0);
  const shown = useRef(null); // `n` szkicu na scenie: ten sam nie wczytuje się co sekundę od nowa
  const as = useRef('track'); // „Szkic jako”: dokładny podmienia szybki w tym samym widoku
  const asked = useRef(0); // numer pytania o listę: liczy się tylko odpowiedź na ostatnie
  const before = useRef(null); // stany z poprzedniej listy; koniec zlecenia to przejście z pracy do szkicu albo błędu

  const showDraft = useCallback(
    (draft, kind) => {
      as.current = kind;
      const track = kind === 'track';
      load(`${draft.n}|${kind}`, track ? 'Tor z odcinków' : 'Pozycje z odcinków', () => (track ? [draft.clip] : draft.poses), { draft, as: kind });
    },
    [load]
  );
  // Inny film na scenie: odcinki, wskazany flyer i szkic należą do swojego filmu.
  const reset = useCallback(
    (entry) => {
      turn.current += 1;
      opened.current = entry?.id ?? null;
      shown.current = null;
      as.current = 'track';
      setOpenId(opened.current);
      setPending(null);
      setRefused(null);
      setPicking(false);
      setFrames(null);
      setSegments(entry?.segments ?? []);
      setFocus(entry?.focus ?? null);
      setEvery(entry?.every ?? null);
      setUpload(entry?.upload ? { as: entry.upload.as, name: entry.upload.name } : UPLOAD);
      clearAnalysis();
    },
    [clearAnalysis]
  );
  /** Zlecenie z kolejki na scenę, z ustawieniami, z którymi było liczone. */
  const open = useCallback(
    (entry) => {
      reset(entry);
      source.current = null;
      time.current = 0;
      setFilm(entry.film ? { url: entry.film, name: entry.name } : null);
    },
    [reset, time, setFilm]
  );
  const openFilm = useCallback(
    (file) => {
      reset(null);
      source.current = file;
      openBase(file);
    },
    [reset, openBase]
  );

  /** Lista od pomocnika, a z nią to, co doszło w otwartym zleceniu: pobrany film i nowy szkic. */
  const refresh = useCallback(async () => {
    const mine = ++asked.current;
    let list;
    try {
      list = await helper('');
    } catch (err) {
      if (mine === asked.current) setDown(err.message);
      return;
    }
    if (mine !== asked.current) return;
    setDown(null);
    // Ta sama lista nie przerysowuje strony (i sceny) co sekundę.
    setJobs((old) => (JSON.stringify(old) === JSON.stringify(list) ? old : list));
    for (const job of list) {
      if (WORKING.includes(before.current?.get(job.id)) && ['drafted', 'error'].includes(job.state)) notify(job);
    }
    // Strona otwarta ponownie: na scenę wraca zlecenie z początku kolejki.
    if (!before.current && list.length && turn.current === 0) open(list[0]);
    before.current = new Map(list.map((job) => [job.id, job.state]));

    const id = opened.current;
    const entry = list.find((job) => job.id === id);
    // Pobrany film staje na scenie; film z dysku już na niej jest.
    if (entry?.film && !source.current) setFilm((f) => (f?.url === entry.film ? f : { url: entry.film, name: entry.name }));
    const n = entry?.draft?.n;
    // Strona otwarta ponownie ma szkic od pomocnika wcześniej niż katalog z produkcji: szkic na niego czeka,
    // inaczej Pozycji spoza katalogu wbudowanego „nie ma w bibliotece”.
    if (!ready || !n || n === shown.current || exporting.current) return;
    // Szkic szybki, potem dokładny w jego miejsce. Obok filmu leży `keypoints.json` zlecenia (pipeline.mjs):
    // klatki z osobą, którą szkic śledzi.
    const picked = fetch(entry.film.replace(/[^/]+$/, 'keypoints.json'))
      .then((res) => res.json())
      .catch(() => null);
    const next = await helper(`/${id}`).catch(() => null);
    if (opened.current !== id || !next?.draft || next.draft.n === shown.current || exporting.current) return;
    shown.current = next.draft.n;
    showDraft(next.draft, as.current);
    const all = (await picked)?.frames;
    if (opened.current === id) setFrames(Array.isArray(all) ? all.filter((f) => f.kps).map(({ t, kps }) => ({ t, kps })) : null);
  }, [open, setFilm, showDraft, ready, exporting]);
  useEffect(() => {
    // Następne pytanie sekundę po odpowiedzi: przy stałym rytmie wolna strona odrzucałaby każdą jako spóźnioną.
    let timer;
    let gone = false;
    const poll = async () => {
      try {
        await refresh();
      } finally {
        if (!gone) timer = setTimeout(poll, 1000);
      }
    };
    poll();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  /** Link do filmu: pomocnik pobiera go w tle, zlecenie od razu staje na scenie. Odmowa leci do wołającego. */
  const openLink = useCallback(
    async (url, cut = {}) => {
      const { id } = await helper('', { method: 'POST', headers: AS_JSON, body: JSON.stringify({ url, ...cut }) });
      open({ id });
      await refresh();
    },
    [open, refresh]
  );
  const makeDraft = useCallback(async () => {
    const mine = turn.current;
    setRefused(null);
    setPending(opened.current ? 'draft' : 'upload');
    try {
      // Film z dysku: pomocnik dostaje go teraz, raz; przy kolejnym szkicu ma już i plik, i wykryte sekundy.
      const id = opened.current ?? (await helper(`?name=${encodeURIComponent(source.current.name)}`, { method: 'PUT', body: source.current })).id;
      if (turn.current !== mine) return;
      opened.current = id;
      setOpenId(id);
      // Pozycje odcinków pomocnik bierze z własnej kopii katalogu.
      await helper(`/${id}/draft`, { method: 'POST', headers: AS_JSON, body: JSON.stringify({ segments, focus, every, upload }) });
    } catch (err) {
      if (turn.current === mine) setRefused(err.message);
    }
    if (turn.current === mine) setPending(null);
    await refresh();
  }, [segments, focus, every, upload, refresh]);
  /** „Wgraj teraz”: bieżący szkic (także szybki) na produkcję, jako to, co wybrano. */
  const sendNow = useCallback(async () => {
    const mine = turn.current;
    setRefused(null);
    setPending('send');
    try {
      await helper(`/${opened.current}/upload`, { method: 'POST', headers: AS_JSON, body: JSON.stringify(upload) });
    } catch (err) {
      if (turn.current === mine) setRefused(err.message);
    }
    if (turn.current === mine) setPending(null);
    await refresh();
  }, [upload, refresh]);
  /** Zmiana w kolejce (anulowanie, przesunięcie); cokolwiek odpowie pomocnik, lista pokazuje stan po niej. */
  const queue = useCallback(
    async (path, init) => {
      try {
        await helper(path, init);
      } finally {
        await refresh();
      }
    },
    [refresh]
  );
  const cancel = useCallback((id) => queue(`/${id}`, { method: 'DELETE' }), [queue]);
  /** Nieudane zlecenie jeszcze raz, z tymi samymi ustawieniami. */
  const retry = useCallback(
    ({ id, segments, focus, every, upload }) =>
      queue(`/${id}/draft`, { method: 'POST', headers: AS_JSON, body: JSON.stringify({ segments, focus: focus ?? null, every: every ?? null, upload: upload ? { as: upload.as, name: upload.name } : UPLOAD }) }),
    [queue]
  );
  // `index` liczy czekające (0 = następne), jak w pomocniku.
  const move = useCallback((id, index) => queue(`/${id}/move`, { method: 'POST', headers: AS_JSON, body: JSON.stringify({ index }) }), [queue]);

  return {
    ...video,
    jobs,
    job: jobs.find((j) => j.id === openId) ?? null,
    openId,
    down,
    pending,
    refused,
    busy: Boolean(pending),
    segments,
    setSegments,
    focus,
    setFocus,
    every,
    setEvery,
    upload,
    setUpload,
    sendNow,
    picking,
    setPicking,
    frames,
    open,
    openFilm,
    openLink,
    makeDraft,
    showDraft,
    cancel,
    move,
    retry,
  };
}
