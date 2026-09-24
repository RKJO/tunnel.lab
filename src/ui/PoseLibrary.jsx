import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';

/**
 * Biblioteka zakładki Pozycje (pasek-boczny, Z3): szukajka i katalog. Klik ustawia
 * pozycję na zaznaczonym waypoincie — jak dotąd, to nadal główny ruch przy układaniu toru.
 */
export function PoseLibrary({ poses, poseId, onPick, onDelete, rel }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(poses, rel.visible);
  const shown = q ? inFilter.filter((p) => (p.name ?? p.id).toLowerCase().includes(q)) : inFilter;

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
      <div className="panel__stack">
        {shown.map((p) => (
          <div key={p.id} className={`row ${rel.source === p.id ? 'row--source' : ''}`}>
            <div className="row__body">
              <button
                type="button"
                className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                onClick={() => onPick(p.id)}
              >
                {p.name}
              </button>
              {rel.links(p.id)}
            </div>
            {p.custom && (
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń pozycję"
                aria-label={`Usuń pozycję ${p.name}`}
                onClick={() => confirmDelete(`pozycję "${p.name}"`) && onDelete(p.id)}
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="panel__note">Klik ustawia pozycję na zaznaczonym waypoincie.</p>
    </section>
  );
}
