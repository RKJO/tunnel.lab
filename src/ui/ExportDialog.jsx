import { useEffect, useMemo, useState } from 'react';
import { createFilmStack, filmSamples } from '../scene/filmStack.js';
import { creditedCanvas } from '../scene/skyCredit.js';
import { FORMATS, FPS, frameTimes, exportFileName, renderVideo, timeLeft } from '../scene/videoExport.js';

const KIND_LABEL = { tor: 'Tor', figura: 'Figura', sekwencja: 'Sekwencja' };
/** Szybki eksport zostaje domyślny (właściciel 23.12); `film` liczy każdą klatkę wiele razy. */
const QUALITIES = { fast: 'Szybki', film: 'Jak z filmu' };
const seconds = (x) => x.toFixed(1).replace('.', ',');
const megabytes = (bytes) => (bytes / 1e6).toFixed(1).replace('.', ',');

/**
 * Okno „Eksport wideo” (spec `2026-10-02-eksport-wideo-design.md`, D7–D11).
 *
 * `value` to stan eksportu z `App` ({ format, quality, path, job }); `job` ≠ null = trwa render i `<Canvas>`
 * stoi na `frameloop="never"`. Render startuje w efekcie na zmianę `job` — czyli PO commicie,
 * w którym płótno przeszło na ręczne krokowanie. „Przerwij” i Esc zerują `job`, a sprzątanie
 * efektu przerywa render. Z playera bierzemy tylko stabilne refy i `useCallback` — sam obiekt
 * `player` jest nowy przy każdym renderze `Studio` i w zależnościach restartowałby render.
 *
 * Okno jest nie-modalne: w ustawieniach można dalej kręcić kamerą, zmieniać ujęcie i Warstwy
 * (podgląd kadru, D8). W trakcie renderu osłona łapie mysz, a słuchacz w fazie przechwytywania
 * klawisze — skróty kamery i Ctrl+Z nie mogą zmienić kadru w połowie filmu.
 */
export function ExportDialog({ value, onChange, three, player, bounds, kind, sky }) {
  const [phase, setPhase] = useState({ name: 'setup' });
  const { time, exporting, seek, stop, speed } = player;
  const times = useMemo(
    () => frameTimes({ start: bounds.start, duration: bounds.duration, speed }),
    [bounds.start, bounds.duration, speed]
  );
  const rendering = Boolean(value.job);
  // Po „Przerwij” poprzedni render jeszcze chwilę się zwija (cancel, powrót czasu): drugi wystartowany w tym
  // czasie dostałby od niego `exporting = false` w połowie.
  const busy = rendering || phase.name === 'rendering';
  const format = FORMATS[value.format];

  const patch = (p) => onChange((v) => ({ ...v, ...p }));
  const close = () => onChange(null);
  const start = () => {
    // Pauza w tym samym commicie co zadanie: zegar sceny nie może dokładać własnej delty.
    stop();
    setPhase({ name: 'rendering', k: 0, n: times.length });
    patch({ job: { times } });
  };

  useEffect(() => {
    if (!value.job) return undefined;
    const ctrl = new AbortController();
    const block = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') onChange((v) => v && { ...v, job: null });
    };
    window.addEventListener('keydown', block, true);
    const film = value.quality === 'film';
    const size = FORMATS[value.format];
    let first = null;
    // Podpis źródeł Nieba jest na stronie, nie na płótnie sceny: w filmie trzeba go dorysować.
    Promise.resolve(sky ? creditedCanvas(three.current().gl.domElement, size) : {})
      .then((credited) =>
        renderVideo({
          three: three.current,
          player: { time, exporting, seek },
          times: value.job.times,
          format: size,
          film: film ? { samples: filmSamples(), createStack: createFilmStack } : null,
          signal: ctrl.signal,
          onProgress: (k, n) => {
            // Od pierwszej gotowej klatki: przed nią są rozgrzewka i kompilacja shaderów.
            first ??= performance.now();
            setPhase({ name: 'rendering', k, n, left: timeLeft(performance.now() - first, k - 1, n - 1) });
          },
          ...credited,
        })
      )
      .then((blob) =>
        setPhase(
          blob
            ? { name: 'done', url: URL.createObjectURL(blob), size: blob.size, file: exportFileName(kind, value.format) }
            : { name: 'setup' }
        )
      )
      .catch((e) => setPhase({ name: 'error', message: e.message }))
      .finally(() => onChange((v) => v && { ...v, job: null }));
    return () => {
      window.removeEventListener('keydown', block, true);
      ctrl.abort();
    };
  }, [value.job, value.format, value.quality, sky, kind, three, time, exporting, seek, onChange]);

  // Adres `blob:` trzyma plik w pamięci — zwalniany, gdy wynik znika (nowy render, zmiana formatu, zamknięcie).
  useEffect(() => (phase.url ? () => URL.revokeObjectURL(phase.url) : undefined), [phase.url]);

  const choose = (p) => {
    setPhase({ name: 'setup' });
    patch(p);
  };

  return (
    <>
      {rendering && <div className="export-shield" aria-hidden="true" />}
      <dialog
        open
        className="export"
        aria-labelledby="export-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !rendering) close();
        }}
      >
        <p className="export__title" id="export-title">
          Eksport wideo
        </p>

        <div className="camrail export__formats" role="radiogroup" aria-label="Format filmu">
          {Object.entries(FORMATS).map(([key, f]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={key === value.format}
              className="camrail__key"
              disabled={busy}
              onClick={() => choose({ format: key })}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="camrail export__formats" role="radiogroup" aria-label="Jakość filmu">
          {Object.entries(QUALITIES).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={key === value.quality}
              className="camrail__key"
              disabled={busy}
              onClick={() => choose({ quality: key })}
            >
              {label}
            </button>
          ))}
        </div>
        {value.quality === 'film' && (
          <p className="export__info">
            {sky ? 'Gładkie krawędzie i rozmycie ruchu.' : 'Gładkie krawędzie, rozmycie ruchu i światło zza flyera.'}{' '}
            Liczy się dłużej, możesz przerwać.
          </p>
        )}

        <label className="export__check">
          <input
            type="checkbox"
            checked={value.path}
            disabled={rendering}
            onChange={(e) => patch({ path: e.target.checked })}
          />
          Linia toru
        </label>

        <p className="export__info">
          {KIND_LABEL[kind]} · {seconds(times.length / FPS)} s{speed !== 1 && ` (tempo ${speed.toFixed(2)}×)`} ·{' '}
          {format.width}×{format.height} · {FPS} kl./s · MP4 (H.264), bez dźwięku. Kadr jak w scenie teraz —
          kamerę i warstwy możesz jeszcze zmienić.
          {sky && ' Na dole filmu będzie podpis źródeł zdjęć nieba.'}
        </p>

        {phase.name === 'rendering' && (
          <>
            <progress max={phase.n} value={phase.k} />
            <p className="export__status" aria-live="polite">
              Klatka {phase.k} z {phase.n}
              {phase.left && ` · zostało ok. ${phase.left}`}
            </p>
          </>
        )}
        {phase.name === 'done' && (
          <p className="export__status" aria-live="polite">
            Gotowe — {megabytes(phase.size)} MB.
          </p>
        )}
        {phase.name === 'error' && (
          <p className="export__status export__status--error" role="alert">
            Eksport nie powiódł się: {phase.message}
          </p>
        )}

        <div className="export__actions">
          {rendering ? (
            <button type="button" className="btn" onClick={() => patch({ job: null })}>
              Przerwij
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={close}>
                Zamknij
              </button>
              <button
                type="button"
                className={phase.name === 'done' ? 'btn' : 'btn btn--primary'}
                disabled={!times.length || busy}
                onClick={start}
                autoFocus
              >
                {phase.name === 'done' ? 'Renderuj ponownie' : 'Renderuj'}
              </button>
              {phase.name === 'done' && (
                <a className="btn btn--primary" href={phase.url} download={phase.file}>
                  Pobierz MP4
                </a>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
