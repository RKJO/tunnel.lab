import { useEffect, useState } from 'react';
import {
  listPoses,
  savePose as storePose,
  removePose as dropPose,
  listClips,
  saveTrack as storeTrack,
  removeTrack as dropTrack,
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
} from '../data/repo.js';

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
export function useLibrary({ onAuthProblem } = {}) {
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

  // Pozycja, której nie dało się usunąć, bo używa jej jeden lub więcej torów (409).
  const [deleteBlockedBy, setDeleteBlockedBy] = useState(null);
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
      });
    // Jednorazowy bootstrap katalogu — celowo bez zależności.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Zapis pozycji. Oddaje `id` z serwera; przy niepowodzeniu odkłada kopię i rzuca. */
  const savePose = async ({ name, category, pose }) => {
    try {
      const { poses, id } = await storePose({ name, category, pose });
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
      // 409: pozycja jest użyta w torach. Serwer odmówił, nic nie zniknęło —
      // instruktor ma dostać komunikat, który wskazuje jakie tory ją trzymają.
      if (err instanceof ApiError && err.status === 409) {
        const names = (err.body?.clips ?? []).map(
          (slug) => tracks.find((t) => t.id === slug)?.label ?? slug,
        );
        setDeleteBlockedBy(names);
        return false;
      }
      console.error(err);
      setDeleteFailed('Nie udało się usunąć pozycji. Spróbuj ponownie.');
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

  const removeTrack = async (id) => {
    try {
      setTracks(await dropTrack(id));
    } catch (err) {
      console.error(err);
      setDeleteFailed('Nie udało się usunąć toru. Spróbuj ponownie.');
    }
  };

  /** Zapis formacji — ten sam kształt co `saveTrack`. */
  const saveFormation = async ({ name, count, flyers }) => {
    try {
      const { formations: list, id } = await storeFormation({ name, count, flyers });
      setFormations(list);
      setPendingFormationSave(null);
      setRetryFormationFailed(false);
      return id;
    } catch (err) {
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
    } catch (err) {
      console.error(err);
      setDeleteFailed('Nie udało się usunąć formacji. Spróbuj ponownie.');
    }
  };

  return {
    custom,
    tracks,
    formations,
    pending,
    retryFailed,
    pendingTrack,
    retryTrackFailed,
    pendingFormation: pendingFormationSave,
    retryFormationFailed,
    deleteBlockedBy,
    dismissDeleteBlocked: () => setDeleteBlockedBy(null),
    deleteFailed,
    dismissDeleteFailed: () => setDeleteFailed(null),
    savePose,
    removePose,
    retryPoseSave,
    saveTrack,
    retryTrackSave,
    removeTrack,
    saveFormation,
    retryFormationSave,
    removeFormation,
  };
}
