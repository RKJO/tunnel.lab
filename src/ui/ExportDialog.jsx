import { useMemo } from 'react';
import { FORMATS, FPS, frameTimes } from '../scene/videoExport.js';

const KIND_LABEL = { tor: 'Tor', figura: 'Figura', sekwencja: 'Sekwencja' };
const seconds = (x) => x.toFixed(1).replace('.', ',');

/**
 * Okno „Eksport wideo” (spec `2026-10-02-eksport-wideo-design.md`, D7, D8, D11) — ustawienia.
 * Nie-modalne: przy otwartym oknie można dalej kręcić kamerą, zmieniać ujęcie i Warstwy, a scena
 * pokazuje kadr filmu (`ExportFrame`). Stan (`value`) mieszka w `App`, bo czyta go też `<Canvas>`.
 */
export function ExportDialog({ value, onChange, player, bounds, kind }) {
  const { speed } = player;
  const times = useMemo(
    () => frameTimes({ start: bounds.start, duration: bounds.duration, speed }),
    [bounds.start, bounds.duration, speed]
  );
  const format = FORMATS[value.format];
  const patch = (p) => onChange((v) => ({ ...v, ...p }));
  const close = () => onChange(null);

  return (
    <dialog
      open
      className="export"
      aria-labelledby="export-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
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
            onClick={() => patch({ format: key })}
          >
            {f.label}
          </button>
        ))}
      </div>

      <label className="export__check">
        <input type="checkbox" checked={value.path} onChange={(e) => patch({ path: e.target.checked })} />
        Linia toru
      </label>

      <p className="export__info">
        {KIND_LABEL[kind]} · {seconds(times.length / FPS)} s{speed !== 1 && ` (tempo ${speed.toFixed(2)}×)`} ·{' '}
        {format.width}×{format.height} · {FPS} kl./s · MP4 (H.264), bez dźwięku. Kadr jak w scenie teraz —
        kamerę i warstwy możesz jeszcze zmienić.
      </p>

      <div className="export__actions">
        <button type="button" className="btn" onClick={close}>
          Zamknij
        </button>
      </div>
    </dialog>
  );
}
