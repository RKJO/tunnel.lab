import { useState } from 'react';
import { pick } from '../ui/VideoTab.jsx';
import { plural } from '../ui/Relations.jsx';
import { WORKING } from './useLocalFilm.js';

export const percent = ({ progress = 0 }) => `${Math.round(progress * 100)} %`;
// Etap zlecenia po polsku: nazwa i szczegół. Dopasowanie (`fit`) idzie dwa razy: przed szkicem szybkim i po SAM.
const STAGE = {
  download: () => ['Pobieranie filmu'],
  film: () => ['Film gotowy', 'zaznacz odcinki'],
  queued: (job) => ['Czeka', job.position > 1 ? `${job.position + 1}. w kolejce` : 'następny w kolejce'],
  detect: (job) => ['Szkic szybki', `wykrywanie sylwetki · ${percent(job)}`],
  camera: (job) => ['Szkic szybki', `kamera filmu · ${percent(job)}`],
  fit: (job) => [job.draft ? 'Szkic dokładny' : 'Szkic szybki', 'dopasowanie'],
  body3d: (job) => ['Szkic dokładny', `SAM 3D Body · ${percent(job)}`],
  drafted: (job) => ['Gotowy', job.draft?.kind === 'accurate' ? 'szkic dokładny' : 'szkic szybki'],
  cancelled: () => ['Anulowany'],
  error: () => ['Nie udało się'],
};
export const stage = (job) => STAGE[job.state]?.(job) ?? [job.state];
/** Co zrobić z nieudanym zleceniem: film bez pliku wraca jako nowy, pusty odcinek się poprawia, reszta idzie jeszcze raz. */
export const nextStep = (job) =>
  !job.film
    ? 'Sprawdź link albo dodaj film z pliku.'
    : /odcin/i.test(job.error)
      ? 'Przesuń odcinek na osi czasu i kliknij „Zrób szkic”.'
      : 'Kliknij „Ponów”. Gdy wróci to samo, uruchom „npm run wideo” od nowa.';
/** Czas do końca etapu: „35 min”, od półtorej godziny „3,5 h”. */
export const timeLeft = (eta) =>
  eta < 5400 ? `${Math.max(1, Math.round(eta / 60))} min` : `${(eta / 3600).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} h`;
/** Który szkic zlecenie ma teraz: szybki stoi, dopóki dokładny go nie podmieni. */
export const draftLabel = (job) =>
  !job.draft ? null : job.draft.kind === 'accurate' ? 'szkic dokładny' : WORKING.includes(job.state) ? 'szkic szybki, dokładny w toku' : 'szkic szybki';

const TONE = { drafted: 'wq__job--done', error: 'wq__job--error' };

/**
 * Kolejka w szufladzie (układ C z makiet 13.11): dodanie filmu, zlecenia pomocnika z etapem, postępem i czasem do
 * końca, anulowanie i kolejność czekających. Klik w nazwę stawia zlecenie na scenie i zamyka szufladę.
 */
export function Queue({ video, notes, onClose }) {
  const { jobs, openId } = video;
  const [link, setLink] = useState('');
  // Wycinek długiego filmu (transmisja z zawodów) i dwa widoki obok siebie; puste „od”/„do” = cały film.
  const [cut, setCut] = useState({ from: '', to: '', split: false });
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);
  const [allowed, setAllowed] = useState(() => (typeof Notification === 'undefined' ? 'denied' : Notification.permission));
  // Prośba do pomocnika z szuflady; odmowa zostaje pod formularzem, a szuflada otwarta.
  const ask = async (request) => {
    setAsking(true);
    setError(null);
    try {
      await request();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setAsking(false);
    }
  };
  const last = Math.max(0, ...jobs.map((job) => job.position));
  const counting = jobs.some((job) => job.position === 0);
  return (
    <aside className="wapp__drawer" id="kolejka" aria-label="Kolejka">
      <div className="wapp__queuehead">
        <h2 className="tuner__colname">Kolejka</h2>
        <span className="wq__meta">
          {jobs.length} {plural(jobs.length, ['film', 'filmy', 'filmów'])}
          {counting && ' · 1 się liczy'}
        </span>
        <button type="button" className="btn btn--sm btn--ghost" aria-label="Zamknij kolejkę" onClick={onClose}>
          ×
        </button>
      </div>
      <form
        className="filerow"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!(await ask(() => video.openLink(link, cut)))) return;
          setLink('');
          setCut({ from: '', to: '', split: false });
          onClose();
        }}
      >
        <input
          type="url"
          className="input input--sm"
          placeholder="Link z Instagrama albo YouTube"
          aria-label="Link do filmu"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <label className="btn btn--sm">
          Plik…
          <input
            type="file"
            accept="video/*"
            hidden
            onChange={pick((file) => {
              video.openFilm(file);
              onClose();
            })}
          />
        </label>
        <button type="submit" className="btn btn--sm btn--primary" disabled={!link.trim() || asking}>
          Dodaj
        </button>
        <div className="filerow">
          <input
            className="input input--sm"
            placeholder="od 3:56:10"
            aria-label="Wycinek od"
            value={cut.from}
            onChange={(e) => setCut((c) => ({ ...c, from: e.target.value }))}
          />
          <input
            className="input input--sm"
            placeholder="do 3:56:38"
            aria-label="Wycinek do"
            value={cut.to}
            onChange={(e) => setCut((c) => ({ ...c, to: e.target.value }))}
          />
          <label className="panel__note">
            <input type="checkbox" checked={cut.split} onChange={(e) => setCut((c) => ({ ...c, split: e.target.checked }))} /> Dwa widoki obok siebie
          </label>
        </div>
      </form>
      <p className="panel__note">Film zostaje na tym komputerze.</p>
      {error && (
        <p className="panel__note panel__note--warn" role="alert">
          {error}
        </p>
      )}
      <ol className="wq">
        {jobs.map((job) => {
          const [name, detail] = stage(job);
          const title = job.name ?? 'Nowy film';
          // Gotowe zlecenie ma swój szkic już w nazwie etapu.
          const meta = [job.eta != null && `zostało ok. ${timeLeft(job.eta)}`, job.state !== 'drafted' && draftLabel(job)].filter(Boolean).join(' · ');
          return (
            <li key={job.id} className={`wq__job ${job.position === 0 ? 'wq__job--run' : (TONE[job.state] ?? '')} ${job.id === openId ? 'wq__job--on' : ''}`}>
              <button
                type="button"
                className="wq__name"
                title="Pokaż na scenie"
                onClick={() => {
                  video.open(job);
                  onClose();
                }}
              >
                {title}
              </button>
              <span className="wq__stage">
                <b>{name}</b>
                {detail && ` · ${detail}`}
              </span>
              {job.position === 0 && <progress className="wq__prog" value={job.progress ?? 0} aria-label={`Postęp: ${title}`} />}
              {job.state === 'error' && (
                <span className="wq__msg wq__msg--error">
                  {job.error} <span className="wq__next">{nextStep(job)}</span>
                </span>
              )}
              {job.state === 'error' && job.film && job.segments?.length > 0 && (
                <button type="button" className="btn btn--sm" aria-label={`Ponów: ${title}`} disabled={asking} onClick={() => ask(() => video.retry(job))}>
                  Ponów
                </button>
              )}
              {job.note && <span className="wq__msg">{job.note}</span>}
              {(meta || job.position >= 0) && (
                <div className="wq__row">
                  <span className="wq__meta">{meta}</span>
                  {job.position >= 0 && (
                    <span className="wq__acts">
                      {job.position > 0 && (
                        <>
                          <button type="button" className="btn btn--ghost wq__act" aria-label={`Wyżej: ${title}`} disabled={asking || job.position === 1} onClick={() => ask(() => video.move(job.id, job.position - 2))}>
                            ↑
                          </button>
                          <button type="button" className="btn btn--ghost wq__act" aria-label={`Niżej: ${title}`} disabled={asking || job.position === last} onClick={() => ask(() => video.move(job.id, job.position))}>
                            ↓
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn--ghost wq__act" aria-label={`Anuluj: ${title}`} disabled={asking} onClick={() => ask(() => video.cancel(job.id))}>
                        ×
                      </button>
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {allowed === 'default' && (
        <button type="button" className="btn btn--sm" onClick={async () => setAllowed(await Notification.requestPermission())}>
          Powiadom mnie, gdy szkic będzie gotowy
        </button>
      )}
      {allowed === 'granted' && <p className="panel__note">Gdy szkic będzie gotowy, przeglądarka pokaże powiadomienie.</p>}
      {notes.map((note) => (
        <p key={note} className="panel__note panel__note--warn">
          {note}
        </p>
      ))}
    </aside>
  );
}
