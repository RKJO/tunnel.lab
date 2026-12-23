import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { stepsWord } from './sequenceMode.js';
import { ColHead, CopyIcon, NoMatch, PublicMark, TrashIcon } from './Relations.jsx';
import { FORMATION_COUNTS } from '../scene/formations.js';
import { DisciplineChips } from './DisciplineChips.jsx';

/** Zapisane Sekwencje: grupy n-way (G3), filtr działu, otwarcie, „Kopiuj" dla cudzych, × dla własnych (superuser: dla wszystkich). */
export function SavedSequences({ sequences, disciplines = [], loadedId = null, onOpen, onDelete, onCopy, admin = false, rel }) {
  const [discFilter, setDiscFilter] = useState(null);
  if (!sequences.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  const inFilter = visibleRows(sequences, rel.visible);
  const shown = inFilter.filter((s) => !discFilter || s.disciplines.includes(discFilter));
  return (
    <>
      {rel.head(sequences.length, inFilter.length)}
      <div className="panel__sectionbody">
      {inFilter.length === 0 ? (
        <p className="panel__note">Ta rzecz nie jest jeszcze w żadnej Sekwencji.</p>
      ) : (
        <>
          <DisciplineChips
            disciplines={disciplines}
            selected={discFilter ? [discFilter] : []}
            onToggle={(slug) => setDiscFilter(discFilter === slug ? null : slug)}
            label="Filtr działu"
          />
          {shown.length === 0 && <NoMatch onClear={() => setDiscFilter(null)} label="Wyczyść filtr działu" />}
          <ColHead level="sequences" actions={admin ? 2 : 1} />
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
                      {onCopy && s.published && <PublicMark />}
                      {rel.counts(s.id)}
                      {!(onCopy || onDelete) ? (
                        <span className="row__slot" />
                      ) : (
                        <>
                          {/* Jak w `SavedFormations`: superuser ma kopię (albo puste miejsce) i kosz. */}
                          {s.mine === false ? (
                            <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Sekwencję ${s.label}`} title="Kopiuj do siebie" onClick={() => onCopy(s.id)}>
                              <CopyIcon />
                            </button>
                          ) : (
                            admin && <span className="row__slot" />
                          )}
                          {(s.mine !== false || admin) && (
                            <button type="button" className="btn btn--icon row__act row__act--del" title="Usuń Sekwencję" aria-label={`Usuń Sekwencję ${s.label}`} onClick={() => onDelete(s.id)}>
                              <TrashIcon />
                            </button>
                          )}
                        </>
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
