import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { groupByKind, kindOf } from '../data/poseKinds.js';
import { confirmDelete } from './confirmDelete.js';
import { ColHead } from './Relations.jsx';

/**
 * Biblioteka Pozycji we wspólnej zakładce (pasek v2, W1–W9): szukajka, grupy kategorii i
 * wiersz w jednej linii — nazwa, „w n Torach”, ×. Klik ustawia pozycję na zaznaczonym
 * waypoincie — jak dotąd, to nadal główny ruch przy układaniu toru. Filtr powiązań, chip
 * kategorii (`kind`, z `ControlPanel`) i szukajka łączą się przez AND (F4).
 */
export function PoseLibrary({ poses, poseId, onPick, onDelete, rel, kinds, kind = null, onClearKind }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(poses, rel.visible);
  const shown = inFilter
    .filter((p) => !kind || kindOf(p, kinds) === kind)
    .filter((p) => !q || (p.name ?? p.id).toLowerCase().includes(q));

  return (
    <section className="panel__section" aria-label="Biblioteka pozycji">
      {rel.head(poses.length, inFilter.length)}
      <input
        type="search"
        className="input"
        placeholder="Szukaj pozycji"
        aria-label="Szukaj pozycji"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ColHead level="poses" actions={1} />
      <div className="panel__stack">
        {groupByKind(shown, kinds).map((g) => (
          <div key={g.slug} className="libgroup" role="group" aria-label={g.name}>
            <p className="libgroup__h">
              {g.name} · {g.rows.length}
            </p>
            {g.rows.map((p) => (
              <div
                key={p.id}
                className={`row ${p.id === poseId ? 'row--on' : ''} ${rel.source === p.id ? 'row--source' : ''}`}
              >
                {/* W7: nazwa dostępna to sama nazwa, bez „ · w edytorze” (jak v1); `btn--on` czyta e2e. */}
                <button
                  type="button"
                  className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                  title={p.name}
                  onClick={() => onPick(p.id)}
                >
                  <span className="row__name">{p.name}</span>
                </button>
                {rel.counts(p.id)}
                {p.custom ? (
                  <button
                    type="button"
                    className="btn btn--icon row__act"
                    title="Usuń pozycję"
                    aria-label={`Usuń pozycję ${p.name}`}
                    onClick={() => confirmDelete(`pozycję "${p.name}"`) && onDelete(p.id)}
                  >
                    &times;
                  </button>
                ) : (
                  <span className="row__slot" />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="panel__note">
          Nic nie pasuje.{' '}
          <button
            type="button"
            className="linkbtn"
            onClick={() => {
              setQuery('');
              onClearKind();
            }}
          >
            Wyczyść szukajkę i kategorię
          </button>
        </p>
      )}
      <p className="panel__note">Klik ustawia pozycję na zaznaczonym waypoincie. Bez × to szkice z katalogu.</p>
    </section>
  );
}
