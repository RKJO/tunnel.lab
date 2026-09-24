import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';
import { stepsWord } from './sequenceMode.js';

/** Zapisane Sekwencje: otwarcie, „Kopiuj" dla cudzych, × tylko dla własnych (spec, ustalenie 8). */
export function SavedSequences({ sequences, loadedId = null, onOpen, onDelete, onCopy, rel }) {
  if (!sequences.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  const shown = visibleRows(sequences, rel.visible);
  return (
    <>
      {rel.head(sequences.length, shown.length)}
      {shown.length === 0 ? (
        <p className="panel__note">Ta rzecz nie jest jeszcze w żadnej Sekwencji.</p>
      ) : (
        <div className="panel__stack">
          {shown.map((s) => (
            <div key={s.id} className={`row ${rel.source === s.id ? 'row--source' : ''}`}>
              <div className="row__body">
                <button type="button" className="btn row__main figrow" onClick={() => onOpen(s)}>
                  <span className="figrow__label">
                    {s.label}
                    {s.id === loadedId ? ' · w edytorze' : ''}
                  </span>
                  <span className="figrow__meta">
                    {s.count}-way · {s.steps.length} {stepsWord(s.steps.length)}{s.mine === false ? ' · katalog' : ''}
                  </span>
                </button>
                {rel.links(s.id)}
              </div>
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
      )}
    </>
  );
}
