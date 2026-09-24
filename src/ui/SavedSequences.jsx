import { confirmDelete } from './confirmDelete.js';
import { stepsWord } from './sequenceMode.js';

/** Zapisane Sekwencje: otwarcie, „Kopiuj" dla cudzych, × tylko dla własnych (spec, ustalenie 8). */
export function SavedSequences({ sequences, loadedId = null, onOpen, onDelete, onCopy }) {
  if (!sequences.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  return (
    <div className="panel__stack">
      {sequences.map((s) => (
        <div key={s.id} className="row">
          <button type="button" className="btn row__main figrow" onClick={() => onOpen(s)}>
            <span className="figrow__label">
              {s.label}
              {s.id === loadedId ? ' · w edytorze' : ''}
            </span>
            <span className="figrow__meta">
              {s.count}-way · {s.steps.length} {stepsWord(s.steps.length)}{s.mine === false ? ' · katalog' : ''}
            </span>
          </button>
          {s.mine === false ? (
            <button type="button" className="btn btn--sm btn--fit" onClick={() => onCopy(s.id)}>
              Kopiuj
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--icon"
              title="Usuń Sekwencję"
              aria-label={`Usuń Sekwencję ${s.label}`}
              onClick={() => confirmDelete(`Sekwencję "${s.label}"`) && onDelete(s.id)}
            >
              &times;
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
