import { useEffect, useRef } from 'react';
import { sayTime } from '../data/notes.js';

/** Moment z osi czasu w refie, jak `Scrub`: idzie za suwakiem bez renderowania co klatkę. */
function Now({ moment }) {
  const out = useRef();
  useEffect(() => {
    let id;
    const tick = () => {
      if (out.current) out.current.textContent = sayTime(moment());
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [moment]);
  return <b ref={out} />;
}

/**
 * Uwagi do otwartego rekordu (właściciel 30.12.2026): co poprawić i w której sekundzie. Dotknięcie czasu przewija lot.
 * `moment` = null przy samej Pozycji, bo nie ma osi czasu. Treść trzyma rodzic, żeby przeżyła zamknięcie panelu.
 */
export function NotesPanel({ notes, moment, onSeek, text, onText, saving, onAdd, onDone, onRemove, onClear = null }) {
  return (
    <section className="notes" aria-label="Uwagi">
      {notes.length > 0 && (
        <ul>
          {notes.map((n) => (
            <li key={n.id} className={n.done ? 'notes__done' : undefined}>
              {n.t != null && (
                <button type="button" className="notes__time" aria-label={`Pokaż moment ${sayTime(n.t)}`} onClick={() => onSeek(n.t)}>
                  {sayTime(n.t)}
                </button>
              )}
              <p>
                {n.text}
                {n.reply && <small>Claude: {n.reply}</small>}
              </p>
              <button type="button" className="notes__act" aria-label={n.done ? 'Otwórz uwagę ponownie' : 'Załatwione'} aria-pressed={Boolean(n.done)} onClick={() => onDone(n)}>
                ✓
              </button>
              <button type="button" className="notes__act" aria-label="Usuń uwagę" onClick={() => onRemove(n)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !saving) onAdd();
        }}
      >
        <label>
          <span>{moment ? <>Co poprawić w <Now moment={moment} /></> : 'Co poprawić'}</span>
          <textarea rows={2} maxLength={1000} value={text} onChange={(e) => onText(e.target.value)} placeholder="np. nogi za nisko, wyprostuj kolana" />
        </label>
        <div className="notes__row">
          <button type="submit" className="notes__save" disabled={!text.trim() || saving}>
            {saving ? 'Zapisuję…' : 'Zapisz uwagę'}
          </button>
          {onClear && (
            <button type="button" onClick={onClear}>
              Zdejmij „Do poprawy”
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
