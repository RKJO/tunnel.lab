import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { ColHead, CopyIcon, NoMatch, PublicMark, TrashIcon } from './Relations.jsx';
import { FORMATION_COUNTS } from '../scene/formations.js';
import { DisciplineChips } from './DisciplineChips.jsx';

// Figura spoza `FIGURE_GROUPS` (dziś nie zdarza się) trafia do „Dowolna" — grupowanie nie gubi wiersza.
const groupOf = (f) => (FIGURE_GROUPS.includes(f.group) ? f.group : 'free');

/**
 * Zakładka Figury (pasek-boczny, Z3; w kodzie: formacje): biblioteka z filtrami grupy, liczby
 * flyerów i działu, `{n}-way` w wierszu, „Kopiuj" przy cudzych, × przy własnych (superuser: przy wszystkich). „+" wstawia Figurę
 * jako krok otwartej Sekwencji, po zaznaczonym kroku. Figura w edytorze (nazwa, kod, grupa, zapis)
 * stoi w kolumnie edycji, w kroku „Szyk" (`FigureCard`).
 */
export function SavedFormations({ formations, disciplines = [], loadedFormationId, onLoad, onDelete, onCopy, addToSequence = null, admin = false, rel }) {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [countFilter, setCountFilter] = useState(null);
  const [discFilter, setDiscFilter] = useState(null);

  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(formations, rel.visible);
  const shown = inFilter
    .filter((f) => groupFilter === 'all' || groupOf(f) === groupFilter)
    .filter((f) => countFilter === null || f.count === countFilter)
    .filter((f) => !discFilter || f.disciplines.includes(discFilter))
    .filter((f) => !q || `${f.code ?? ''} ${f.label}`.toLowerCase().includes(q));
  const clearable = q || groupFilter !== 'all' || countFilter !== null || discFilter;
  const clearFilters = () => {
    setQuery('');
    setGroupFilter('all');
    setCountFilter(null);
    setDiscFilter(null);
  };

  return (
    <section className="panel__section" aria-label="Biblioteka Figur">
      {addToSequence && (
        <div className="strip">
          <span>„+” wstawia {addToSequence.where}</span>
          <button type="button" className="linkbtn" onClick={addToSequence.onBack}>
            Sekwencja ›
          </button>
        </div>
      )}
      {rel.head(formations.length, inFilter.length)}
      <div className="panel__sectionbody">
      <input
        type="search"
        className="input"
        placeholder="Szukaj Figury (nazwa albo kod)"
        aria-label="Szukaj Figury"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="toolbar">
        <select className="input input--sm" aria-label="Filtr grupy" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
          <option value="all">Wszystkie grupy</option>
          {FIGURE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {FIGURE_GROUP_LABELS[g]}
            </option>
          ))}
        </select>
        <div className="seg" role="group" aria-label="Filtr liczby flyerów">
          <span className="seg__lbl" aria-hidden="true">way</span>
          {FORMATION_COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              className={`seg__btn ${countFilter === c ? 'seg__btn--on' : ''}`}
              aria-pressed={countFilter === c}
              aria-label={`${c}-way`}
              onClick={() => setCountFilter(countFilter === c ? null : c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <DisciplineChips
        disciplines={disciplines}
        selected={discFilter ? [discFilter] : []}
        onToggle={(slug) => setDiscFilter(discFilter === slug ? null : slug)}
        label="Filtr działu"
      />
      <ColHead level="figures" actions={(addToSequence ? 2 : 1) + (admin ? 1 : 0)} />

      {shown.length > 0 && (
        <div className="panel__stack">
          {FIGURE_GROUPS.map((g) => {
            const rows = shown.filter((f) => groupOf(f) === g);
            if (rows.length === 0) return null;
            return (
              <div key={g} className="libgroup" role="group" aria-label={FIGURE_GROUP_LABELS[g]}>
                <p className="libgroup__h">
                  {FIGURE_GROUP_LABELS[g]} · {rows.length}
                </p>
                {rows.map((f) => (
                  <div key={f.id} className={`row ${f.id === loadedFormationId ? 'row--on' : ''} ${rel.source === f.id ? 'row--source' : ''}`}>
                    <button type="button" className="btn row__main" title={f.code ? `${f.code} · ${f.label}` : f.label} onClick={() => onLoad(f)}>
                      <span className="row__name">
                        {f.code && <span className="row__code">{f.code} · </span>}
                        {f.label}
                      </span>
                      {f.id === loadedFormationId && <span className="sr-only"> · w edytorze</span>}
                      <span className="row__meta"> {f.count}-way</span>
                    </button>
                    {onCopy && f.published && <PublicMark />}
                    {rel.counts(f.id)}
                    {addToSequence && (
                      <button
                        type="button"
                        className="btn btn--icon row__act row__act--add"
                        aria-label={`Dodaj ${f.label} do Sekwencji`}
                        title={addToSequence.titleFor(f)}
                        disabled={!addToSequence.canAdd(f)}
                        onClick={() => addToSequence.onAdd(f)}
                      >
                        +
                      </button>
                    )}
                    {!(onCopy || onDelete) ? (
                      <span className="row__slot" />
                    ) : (
                      <>
                        {/* Superuser: kopia (albo puste miejsce) i kosz w każdym wierszu, kolumny równo. */}
                        {f.mine === false ? (
                          <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Figurę ${f.label}`} title="Kopiuj do siebie" onClick={() => onCopy(f.id)}>
                            <CopyIcon />
                          </button>
                        ) : (
                          admin && <span className="row__slot" />
                        )}
                        {(f.mine !== false || admin) && (
                          <button type="button" className="btn btn--icon row__act row__act--del" title="Usuń Figurę" aria-label={`Usuń Figurę ${f.label}`} onClick={() => onDelete(f.id)}>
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
      )}
      {shown.length === 0 && clearable && <NoMatch onClear={clearFilters} label="Wyczyść filtry" />}
      </div>
    </section>
  );
}
