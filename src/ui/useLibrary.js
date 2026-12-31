import { useEffect, useState } from 'react';
import {
  listPoses,
  savePose as storePose,
  removePose as dropPose,
  reorderPoses as orderPoses,
  listClips,
  saveTrack as storeTrack,
  saveDraft as storeDraft,
  removeTrack as dropTrack,
  reviewRecord,
  listNotes,
  changeNote,
  listReels,
  pinFlight,
  listFormations,
  saveFormation as storeFormation,
  removeFormation as dropFormation,
  pendingPose,
  retryPendingPose,
  pendingClip,
  retryPendingClip,
  pendingFormation,
  retryPendingFormation,
  ApiError,
  listSequences,
  saveSequence as storeSequence,
  removeSequence as dropSequence,
  listDisciplines,
  copyRecord,
  setPublished,
  listPoseKinds,
  listPools,
} from '../data/repo.js';
import { conflictMessage } from './conflicts.js';
import { FALLBACK_KINDS } from '../data/poseKinds.js';

/**
 * Biblioteka zapisanych pozycji i torów: katalog z API, zapisy, usuwanie,
 * kopie awaryjne nieudanych zapisów i stany bannerów.
 *
 * Wydzielone ze `Studio`, bo to jeden spójny temat — rozmowa z serwerem
 * i wszystko, co użytkownik ma o niej wiedzieć — a mieszkał w komponencie,
 * który ma na głowie także historię edycji, zaznaczenie i kamerę.
 *
 * Hook NIE dotyka edytora. Skutki uboczne w torze (zdjęcie skasowanej pozycji
 * z waypointów, przestawienie panelu) należą do wołającego — stąd `removePose`
 * zwraca `true` tylko przy prawdziwym usunięciu, a `savePose`/`saveTrack`
 * oddają `id` z serwera i rzucają przy niepowodzeniu, tak jak `repo.js`.
 */
export function useLibrary({ onAuthProblem, withNotes = false } = {}) {
  const [custom, setCustom] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [formations, setFormations] = useState([]);

  // Nieudany zapis: instruktor ma wiedzieć, że coś czeka, i może ponowić.
  // Czytamy na start, ale aktualizujemy na każdy zapis — udany czy nie.
  const [pending, setPending] = useState(() => pendingPose());
  // Sygnał, że ponowienie się nie udało — banner zmienia tekst.
  const [retryFailed, setRetryFailed] = useState(false);

  // To samo co wyżej, ale dla toru — osobny klucz w localStorage, osobny stan,
  // bo to dwa różne, niezależne zapisy, które mogą zawieść niezależnie od siebie.
  const [pendingTrack, setPendingTrack] = useState(() => pendingClip());
  const [retryTrackFailed, setRetryTrackFailed] = useState(false);

  // To samo, dla formacji — trzeci niezależny zapis, trzeci niezależny banner.
  const [pendingFormationSave, setPendingFormationSave] = useState(() => pendingFormation());
  const [retryFormationFailed, setRetryFormationFailed] = useState(false);

  const [sequences, setSequences] = useState([]);
  const [disciplines, setDisciplines] = useState([]);
  const [poseKinds, setPoseKinds] = useState([]);
  const [pools, setPools] = useState([]);
  const [notes, setNotes] = useState([]);
  const [reels, setReels] = useState(null);
  // Rdzeń katalogu i Sekwencje to dwa osobne wczytania; „settled" = oba skończyły (udanie albo nie) —
  // link do rekordu, którego nie ma na listach, może wtedy wylądować na zwykłym starcie.
  const [loaded, setLoaded] = useState({ core: false, sequences: false });
  // Odmowa serwera (409) jako gotowe zdanie — jeden banner dla wszystkich rodzajów
  // rekordów (E6), zamiast osobnego stanu na każdy.
  const [conflict, setConflict] = useState(null);
  // Usunięcie, które się nie udało z innego powodu niż 409 — dotąd przepadało
  // jako nieobsłużona obietnica, a rekord po prostu zostawał na liście.
  const [deleteFailed, setDeleteFailed] = useState(null);

  useEffect(() => {
    /*
     * `GET /api/poses/` jest `IsAuthenticatedOrReadOnly`: anonimowe żądanie
     * dostaje 200 z samym opublikowanym podzbiorem, nie 403. Jeśli sesja
     * wygasła, wczytanie WYGLĄDA na udane, a biblioteka po cichu się kurczy.
     * Podejrzanie pusty wynik (albo błąd) każe sprawdzić sesję jeszcze raz —
     * jednorazowo, bez odpytywania w pętli.
     */
    Promise.all([listPoses(), listClips(), listFormations()])
      .then(([poses, clips, formationList]) => {
        setCustom(poses);
        setTracks(clips);
        setFormations(formationList);
        if (poses.length === 0 && clips.length === 0) onAuthProblem?.();
      })
      .catch((err) => {
        // LoginGate rozróżni sesję od braku serwera, ale sam błąd ma zostać widoczny.
        console.error('Nie udało się wczytać katalogu:', err);
        onAuthProblem?.();
      })
      .finally(() => setLoaded((l) => ({ ...l, core: true })));
    // Jednorazowy bootstrap katalogu — celowo bez zależności.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * Sekwencje i dyscypliny OSOBNO od rdzenia katalogu (E5): awaria nowego
   * endpointu nie może skasować pozycji, torów i Figur, które działały przed A2.
   */
  useEffect(() => {
    listSequences()
      .then(setSequences)
      .catch((err) => console.error('Nie udało się wczytać Sekwencji:', err))
      .finally(() => setLoaded((l) => ({ ...l, sequences: true })));
    listDisciplines()
      .then(setDisciplines)
      .catch((err) => console.error('Nie udało się wczytać dyscyplin:', err));
    listPoseKinds()
      .then(setPoseKinds)
      .catch((err) => console.error('Nie udało się wczytać kategorii Pozycji:', err));
    listPools()
      .then(setPools)
      .catch((err) => console.error('Nie udało się wczytać pul:', err));
  }, []);

  // Uwagi są dla zalogowanych: gość dostałby odmowę.
  useEffect(() => {
    if (!withNotes) return;
    listNotes()
      .then(setNotes)
      .catch((err) => console.error('Nie udało się wczytać uwag:', err));
  }, [withNotes]);

  const is409 = (err) => err instanceof ApiError && err.status === 409;
  const is403 = (err) => err instanceof ApiError && err.status === 403;
  const errorText = (err) => {
    const detail = err.body?.data ?? err.body?.detail ?? err.body;
    return Array.isArray(detail) ? detail.join('; ') : typeof detail === 'string' ? detail : JSON.stringify(detail);
  };
  const ctx = () => ({ tracks, formations, sequences });

  /** Zapis pozycji. Oddaje `id` z serwera; przy niepowodzeniu odkłada kopię i rzuca. */
  const savePose = async ({ name, kind, orientation, pose }) => {
    try {
      const { poses, id } = await storePose({ name, kind, orientation, pose });
      setCustom(poses);
      setPending(null);
      setRetryFailed(false);
      return id;
    } catch (err) {
      setPending(pendingPose());
      setRetryFailed(false);
      throw err;
    }
  };

  /** Usunięcie pozycji. `true` tylko, gdy serwer naprawdę ją skasował. */
  const removePose = async (id) => {
    try {
      setCustom(await dropPose(id));
      return true;
    } catch (err) {
      // 409: pozycja jest w torach albo w lokalnych wersjach kroków Sekwencji.
      if (is409(err)) {
        setConflict(conflictMessage('pose-delete', err.body, ctx()));
        return false;
      }
      console.error(err);
      setDeleteFailed('Nie udało się usunąć pozycji. Spróbuj ponownie.');
      return false;
    }
  };

  /** Kolejność Pozycji w kategorii: `slugs` w nowej kolejności. `true` tylko, gdy serwer ją zapisał. */
  const reorderPoses = async (slugs) => {
    try {
      setCustom(await orderPoses(slugs));
      return true;
    } catch (err) {
      console.error(err);
      setDeleteFailed(
        is403(err)
          ? 'Nie możesz zmienić kolejności cudzych Pozycji.'
          : 'Nie udało się zmienić kolejności. Spróbuj ponownie.'
      );
      return false;
    }
  };

  const retryPoseSave = async () => {
    try {
      const result = await retryPendingPose();
      if (result) {
        setCustom(result.poses);
        setPending(null);
        setRetryFailed(false);
      }
    } catch {
      setPending(pendingPose());
      setRetryFailed(true);
    }
  };

  /** Zapis toru — ten sam kształt co `savePose`: `id` albo kopia awaryjna i wyjątek. */
  const saveTrack = async ({ name, clip, poseId }) => {
    try {
      const { clips, id } = await storeTrack({ name, clip, poseId });
      setTracks(clips);
      setPendingTrack(null);
      setRetryTrackFailed(false);
      return id;
    } catch (err) {
      // 400 nie trafia do kopii awaryjnej (ponowienie nic nie da) — bez bannera błąd byłby niewidoczny.
      if (err instanceof ApiError && err.status === 400) setConflict(`Nie zapisano Toru: ${errorText(err)}`);
      setPendingTrack(pendingClip());
      setRetryTrackFailed(false);
      throw err;
    }
  };

  const retryTrackSave = async () => {
    try {
      const result = await retryPendingClip();
      if (result) {
        setTracks(result.clips);
        setPendingTrack(null);
        setRetryTrackFailed(false);
      }
    } catch {
      setPendingTrack(pendingClip());
      setRetryTrackFailed(true);
    }
  };

  /** Szkic z filmu → rekord z półki „Szkice z filmu”; rzuca, gdy serwer go nie przyjął. */
  const saveDraft = async (clip) => {
    const { clips, id } = await storeDraft(clip);
    setTracks(clips);
    return clips.find((c) => c.id === id);
  };

  /** Zmiana uwagi; `true`, gdy się zapisała. Treść zostaje w polu, dopóki serwer jej nie przyjmie. */
  const saveNote = async (path, options) => {
    try {
      await changeNote(path, options);
    } catch (err) {
      console.error(err);
      setDeleteFailed(is403(err) ? 'Uwagi pisze autor rekordu albo administrator.' : 'Nie udało się zapisać uwagi. Spróbuj ponownie.');
      return false;
    }
    await refresh().catch(console.error); // uwaga już jest zapisana, więc to nie jej błąd
    return true;
  };
  const post = (body) => ({ method: 'POST', body: JSON.stringify(body) });
  const addNote = (note) => saveNote('', post(note));
  const closeNote = (note) => saveNote(`${note.id}/done/`, post({ done: !note.done, reply: note.reply }));
  const removeNote = (note) => saveNote(`${note.id}/`, { method: 'DELETE' });

  // Rozpiska wczytuje się dopiero przy otwarciu wyboru, za każdym razem: zmienia się też w panelu.
  const loadReels = () =>
    listReels()
      .then(setReels)
      .catch((err) => {
        console.error(err);
        setDeleteFailed('Nie udało się wczytać rolek. Spróbuj ponownie.');
      });
  const pinToReel = async (reel, kind, slug, on) => {
    try {
      const saved = await pinFlight(reel.id, kind, slug, on);
      setReels((all) => all.map((r) => (r.id === saved.id ? saved : r)));
    } catch (err) {
      console.error(err);
      setDeleteFailed('Nie udało się zapisać rolki. Spróbuj ponownie.');
    }
  };

  /** Ocena rekordu w przeglądzie; oddaje slug, na którym się dalej pracuje, albo null, gdy się nie udało. */
  const review = async (kind, id, state) => {
    try {
      const slug = await reviewRecord(kind, id, state);
      await refresh();
      return slug;
    } catch (err) {
      console.error(err);
      setDeleteFailed(is403(err) ? 'Rekord ocenia jego autor albo administrator.' : 'Nie udało się zapisać oceny. Spróbuj ponownie.');
      return null;
    }
  };

  const removeTrack = async (id) => {
    try {
      setTracks(await dropTrack(id));
      return true;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('track-delete', err.body, ctx()));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się usunąć toru. Spróbuj ponownie.');
      }
      return false;
    }
  };

  /**
   * Zapis Figury — CAŁY obiekt idzie do repo (E5): wcześniej hook wybierał
   * `{ name, count, flyers }` i przy upsercie ginęły grupa i kod.
   */
  const saveFormation = async (args) => {
    try {
      const { formations: list, id } = await storeFormation(args);
      setFormations(list);
      setPendingFormationSave(null);
      setRetryFormationFailed(false);
      return id;
    } catch (err) {
      // 409: Figura jest w Sekwencjach, a zapis zmienia jej liczbę flyerów.
      if (is409(err)) setConflict(conflictMessage('figure-count', err.body, ctx()));
      setPendingFormationSave(pendingFormation());
      setRetryFormationFailed(false);
      throw err;
    }
  };

  const retryFormationSave = async () => {
    try {
      const result = await retryPendingFormation();
      if (result) {
        setFormations(result.formations);
        setPendingFormationSave(null);
        setRetryFormationFailed(false);
      }
    } catch {
      setPendingFormationSave(pendingFormation());
      setRetryFormationFailed(true);
    }
  };

  const removeFormation = async (id) => {
    try {
      setFormations(await dropFormation(id));
      return true;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('figure-delete', err.body, ctx()));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się usunąć Figury. Spróbuj ponownie.');
      }
      return false;
    }
  };

  /** Zapis Sekwencji. Bez kopii awaryjnej (repo, `ponytail:`) — błąd idzie do bannera i dalej. */
  const saveSequence = async (args) => {
    try {
      const { sequences: list, id } = await storeSequence(args);
      setSequences(list);
      return id;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('figure-count', err.body, ctx()));
      else if (err instanceof ApiError) setConflict(`Nie zapisano Sekwencji: ${errorText(err)}`);
      else setConflict('Nie zapisano Sekwencji — brak połączenia z serwerem. Spróbuj ponownie.');
      throw err;
    }
  };

  const removeSequence = async (id) => {
    try {
      setSequences(await dropSequence(id));
      return true;
    } catch (err) {
      console.error(err);
      setDeleteFailed('Nie udało się usunąć Sekwencji. Spróbuj ponownie.');
      return false;
    }
  };

  /**
   * „Kopiuj do siebie" (spec, ustalenie 8). `copyRecord` unieważnia cache
   * danego rodzaju — lista wczytuje się jeszcze raz, z kopią. Druga kopia → 409.
   */
  const copy = async (kind, id) => {
    const lists = { poses: custom, clips: tracks, formations, sequences };
    const reload = { poses: listPoses, clips: listClips, formations: listFormations, sequences: listSequences };
    const store = { poses: setCustom, clips: setTracks, formations: setFormations, sequences: setSequences };
    try {
      const slug = await copyRecord(kind, id);
      store[kind](await reload[kind]());
      return slug;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('copy', err.body, { records: lists[kind] }));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się skopiować. Spróbuj ponownie.');
      }
      return null;
    }
  };

  /**
   * Publikacja i świeże listy (pusta lista `items` tylko odświeża). Rekord jest już zapisany, więc niepowodzenie to komunikat, nie wyjątek: okno zapisu ma się zamknąć.
   */
  const refresh = async () => {
    const [poses, clips, figures, seqs] = await Promise.all([listPoses(), listClips(), listFormations(), listSequences()]);
    setCustom(poses);
    setTracks(clips);
    setFormations(figures);
    setSequences(seqs);
    if (withNotes) setNotes(await listNotes());
  };

  const publish = async (items) => {
    let failed = null;
    try {
      await setPublished(items);
    } catch (err) {
      failed = is403(err) ? 'cudzy rekord pokazuje albo ukrywa jego autor.' : err instanceof ApiError ? errorText(err) : 'brak połączenia z serwerem.';
    }
    try {
      await refresh();
    } catch (err) {
      console.error(err);
    }
    if (failed) setConflict(`Zapisano, ale nie wszystko zmieniło się na stronie: ${failed}`);
  };

  return {
    publish,
    custom,
    tracks,
    formations,
    pending,
    retryFailed,
    pendingTrack,
    retryTrackFailed,
    pendingFormation: pendingFormationSave,
    retryFormationFailed,
    deleteFailed,
    dismissDeleteFailed: () => setDeleteFailed(null),
    savePose,
    removePose,
    reorderPoses,
    retryPoseSave,
    saveTrack,
    retryTrackSave,
    removeTrack,
    review,
    notes,
    reels,
    loadReels,
    pinToReel,
    addNote,
    closeNote,
    removeNote,
    saveDraft,
    saveFormation,
    retryFormationSave,
    removeFormation,
    sequences,
    settled: loaded.core && loaded.sequences,
    disciplines,
    pools,
    // KT9: lista zapasowa, gdy API padnie; slugi jak seed, więc zapis dalej działa.
    poseKinds: poseKinds.length ? poseKinds : FALLBACK_KINDS,
    setCustom,
    setTracks,
    setFormations,
    setSequences,
    conflict,
    // Odmowa policzona na froncie (panel sprawdza graf przed usunięciem) — ten sam banner co 409.
    showConflict: setConflict,
    dismissConflict: () => setConflict(null),
    saveSequence,
    removeSequence,
    copy,
  };
}
