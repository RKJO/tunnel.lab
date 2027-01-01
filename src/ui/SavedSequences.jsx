import { visibleRows } from '../data/relations.js';
import { stepsWord } from './sequenceMode.js';
import { ColHead, CopyIcon, PublicMark, ReviewMark, RowId, TrashIcon } from './Relations.jsx';
import { sequenceTree } from '../data/libraryTree.js';
import { Tree } from './Tree.jsx';

/** Zapisane Sekwencje: działy, w dyscyplinach dalej liczba osób (G3), otwarcie, „Kopiuj" dla cudzych, × dla własnych (superuser: dla wszystkich). */
export function SavedSequences({ sequences, section, loadedId = null, onOpen, onDelete, onCopy, admin = false, rel, todo = [] }) {
  if (!sequences.length && !todo.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  const inFilter = visibleRows(sequences, rel.visible);
  const row = (s) => (
    <div key={s.id} className={`row ${s.id === loadedId ? 'row--on' : ''} ${rel.source === s.id ? 'row--source' : ''}`}>
      <button type="button" className="btn row__main" title={s.label} onClick={() => onOpen(s)}>
        <span className="row__name">{s.label}</span>
        {s.id === loadedId && <span className="sr-only"> · w edytorze</span>}
        <span className="row__meta">
          {' '}
          {s.steps.length} {stepsWord(s.steps.length)}
        </span>
        <RowId level="sequences" record={s} />
      </button>
      <ReviewMark record={s} />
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
  );
  return (
    <>
      {rel.head(sequences.length, inFilter.length)}
      <div className="panel__sectionbody">
      {inFilter.length + todo.length === 0 ? (
        <p className="panel__note">Ta rzecz nie jest jeszcze w żadnej Sekwencji.</p>
      ) : (
        <>
          <ColHead level="sequences" actions={admin ? 2 : 1} />
          <div className="panel__stack">
            <Tree nodes={sequenceTree([...inFilter, ...todo], section)} row={row} currentId={loadedId} forced={Boolean(rel.visible)} />
          </div>
        </>
      )}
      </div>
    </>
  );
}
