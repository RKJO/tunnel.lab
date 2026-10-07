import { useEffect, useMemo, useState } from 'react';
import { FORMATS, FPS, frameTimes, exportFileName, renderVideo } from '../scene/videoExport.js';

const KIND_LABEL = { tor: 'Tor', figura: 'Figura', sekwencja: 'Sekwencja' };
const seconds = (x) => x.toFixed(1).replace('.', ',');
const megabytes = (bytes) => (bytes / 1e6).toFixed(1).replace('.', ',');

/**
 * Okno „Eksport wideo” (spec `2026-10-02-eksport-wideo-design.md`, D7–D11).
 *
 * `value` to stan eksportu z `App` ({ format, path, job }); `job` ≠ null = trwa render i `<Canvas>`
 * stoi na `frameloop="never"`. Render startuje w efekcie na zmianę `job` — czyli PO commicie,
 * w którym płótno przeszło na ręczne krokowanie. „Przerwij” i Esc zerują `job`, a sprzątanie
 * efektu przerywa render. Z playera bierzemy tylko stabilne refy i `useCallback` — sam obiekt
 * `player` jest nowy przy każdym renderze `Studio` i w zależnościach restartowałby render.
 *
 * Okno jest nie-modalne: w ustawieniach można dalej kręcić kamerą, zmieniać ujęcie i Warstwy
 * (podgląd kadru, D8). W trakcie renderu osłona łapie mysz, a słuchacz w fazie przechwytywania
 * klawisze — skróty kamery i Ctrl+Z nie mogą zmienić kadru w połowie filmu.
 */
export function ExportDialog({ value, onChange, three, player, bounds, kind }) {
  const [phase, setPhase] = useState({ name: 'setup' });
  const { time, exporting, seek, stop, speed } = player;
  const times = useMemo(
    () => frameTimes({ start: bounds.start, duration: bounds.duration, speed }),
    [bounds.start, bounds.duration, speed]
  );
  const rendering = Boolean(value.job);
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
    renderVideo({
      three: three.current,
      player: { time, exporting, seek },
      times: value.job.times,
      format: FORMATS[value.format],
      signal: ctrl.signal,
      onProgress: (k, n) => setPhase({ name: 'rendering', k, n }),
    })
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
  }, [value.job, value.format, kind, three, time, exporting, seek, onChange]);

  // Adres `blob:` trzyma plik w pamięci — zwalniany, gdy wynik znika (nowy render, zmiana formatu, zamknięcie).
  useEffect(() => (phase.url ? () => URL.revokeObjectURL(phase.url) : undefined), [phase.url]);

  const chooseFormat = (key) => {
    setPhase({ name: 'setup' });
    patch({ format: key });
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
              disabled={rendering}
              onClick={() => chooseFormat(key)}
            >
              {f.label}
            </button>
          ))}
        </div>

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
        </p>

        {phase.name === 'rendering' && (
          <>
            <progress max={phase.n} value={phase.k} />
            <p className="export__status" aria-live="polite">
              Klatka {phase.k} z {phase.n}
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
                // Po „Przerwij” poprzedni render jeszcze chwilę się zwija (cancel, powrót czasu) —
                // drugi wystartowany w tym czasie dostałby od niego `exporting = false` w połowie.
                disabled={!times.length || phase.name === 'rendering'}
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
