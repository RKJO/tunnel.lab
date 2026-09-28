import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';
import { stepsWord } from './sequenceMode.js';
import { ColHead, CopyIcon } from './Relations.jsx';
import { FORMATION_COUNTS } from '../scene/formations.js';

/** Zapisane Sekwencje: grupy n-way (G3), otwarcie, „Kopiuj" dla cudzych, × tylko dla własnych. */
export function SavedSequences({ sequences, loadedId = null, onOpen, onDelete, onCopy, rel }) {
  if (!sequences.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  const shown = visibleRows(sequences, rel.visible);
  return (
    <>
      {rel.head(sequences.length, shown.length)}
      {/* Task 3: biblioteka zwinięta ma `hidden`, nie odmontowana. */}
      <div className="panel__sectionbody" hidden={rel.collapsed}>
      {shown.length === 0 ? (
        <p className="panel__note">Ta rzecz nie jest jeszcze w żadnej Sekwencji.</p>
      ) : (
        <>
          <ColHead level="sequences" actions={1} />
          <div className="panel__stack">
            {FORMATION_COUNTS.map((n) => {
              const rows = shown.filter((s) => s.count === n);
              if (rows.length === 0) return null;
              return (
                <div key={n} className="libgroup" role="group" aria-label={`${n}-way`}>
                  <p className="libgroup__h">
                    {n}-way · {rows.length}
                  </p>
                  {rows.map((s) => (
                    <div key={s.id} className={`row ${s.id === loadedId ? 'row--on' : ''} ${rel.source === s.id ? 'row--source' : ''}`}>
                      <button type="button" className="btn row__main" title={s.label} onClick={() => onOpen(s)}>
                        <span className="row__name">{s.label}</span>
                        {s.id === loadedId && <span className="sr-only"> · w edytorze</span>}
                        <span className="row__meta">
                          {' '}
                          {s.steps.length} {stepsWord(s.steps.length)}
                        </span>
                      </button>
                      {rel.counts(s.id)}
                      {s.mine === false ? (
                        <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Sekwencję ${s.label}`} title="Kopiuj do siebie" onClick={() => onCopy(s.id)}>
                          <CopyIcon />
                        </button>
                      ) : (
                        <button type="button" className="btn btn--icon row__act" title="Usuń Sekwencję" aria-label={`Usuń Sekwencję ${s.label}`} onClick={async () => (await confirmDelete(`Sekwencję „${s.label}”`)) && onDelete(s.id)}>
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
      </div>
    </>
  );
}
