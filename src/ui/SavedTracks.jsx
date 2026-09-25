import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';
import { SaveActions } from './SaveActions.jsx';

const STATUS = { new: 'niezapisany', dirty: 'zmiany', clean: 'bez zmian' };

/**
 * Część Toru we wspólnej karcie „W edytorze" (pasek v2, J3) — kluczowana w `ControlPanel` po
 * SLOCIE (`${flyerLabel}|${loadedTrackId}`), nie po samym montowaniu zakładki.
 * Bez tego pole nazwy trzymało tekst poprzedniego toru po „+ Nowy Tor z Pozycją"
 * (K1) albo po przełączeniu aktywnego flyera („Zapisz w Torach ›"): przycisk
 * mówił „Aktualizuj"/„Nadpisz" dla toru, którego już nie ma w tym slocie, a
 * Ctrl+S cicho nadpisywał go świeżym 1-waypointowym torem (final review, I1).
 * Klucz zmienia się dokładnie wtedy, gdy slot naprawdę wskazuje na inny tor,
 * więc remount daje właściwy start bez ręcznego `setName` przy wczytaniu.
 * Od v2 pole nazwy jest tylko dla nowego Toru, a wczytany zapisuje „Aktualizuj „X”” (A1).
 */
export function TrackCard({ tracks, loadedTrackId, onSave, newOnly, status, onToFigure, hotkey = false }) {
  const loaded = tracks.find((t) => t.id === loadedTrackId);

  return (
    <section className="card__part" id="card-track" aria-label="Tor w edytorze">
      <div className="card__title">
        <span className="card__lvl">Tor</span>
        <p className="card__name" title={loaded?.label ?? 'Nowy tor'}>{loaded?.label ?? 'Nowy tor'}</p>
        <span
          className={`pill ${status === 'clean' ? '' : 'pill--dirty'}`}
          title={status === 'dirty' ? 'Zmiany niezapisane' : undefined}
        >
          {STATUS[status]}
        </span>
      </div>
      <SaveActions
        scope="track"
        loaded={loaded && loaded.mine !== false ? loaded : null}
        records={tracks}
        onSave={onSave}
        newOnly={newOnly}
        hotkey={hotkey}
        labels={{
          create: newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor',
          field: 'Nazwa toru',
          placeholder: 'np. Carving dwa obroty',
          noun: 'tor',
        }}
      />
      {loaded && status === 'clean' && !newOnly && (
        <div className="card__links">
          <button type="button" className="linkbtn" onClick={() => onToFigure(loaded)} title="Nowa Figura 1-way z tego Toru">
            → Figura
          </button>
        </div>
      )}
      {newOnly && (
        <p className="panel__note">W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.</p>
      )}
    </section>
  );
}

/**
 * Biblioteka Torów we wspólnej zakładce (pasek v2, J4; kartę składa `ControlPanel`).
 * Wczytanie wchodzi w historię edycji, więc Ctrl+Z wraca do toru sprzed kliknięcia.
 */
export function SavedTracks({
  tracks,
  loadedTrackId,
  onLoad,
  onDelete,
  trackIds = [],
  newTrackIn,
  onNewTrackIn,
  onToFigure,
  rel,
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(tracks, rel.visible);
  const shown = q ? inFilter.filter((t) => (t.label ?? '').toLowerCase().includes(q)) : inFilter;
  // Przy formacji: którzy flyerzy mają ten Tor w edytorze (Z3).
  const holders = (id) => (trackIds.length > 1 ? trackIds.flatMap((x, i) => (x === id ? [`P#${i + 1}`] : [])) : []);

  return (
    <section className="panel__section" aria-label="Biblioteka torów">
      {rel.head(tracks.length, inFilter.length)}
      {/* J9: zawsze — z Pozycją z filtra powiązań albo z Pozycją zaznaczonego waypointu. */}
      <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
        + Nowy Tor z „{newTrackIn.name}”
      </button>
      {tracks.length > 0 && (
        <input
          type="search"
          className="input"
          placeholder="Szukaj toru"
          aria-label="Szukaj toru"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className="panel__stack">
        {shown.map((t) => (
          <div key={t.id} className={`row ${rel.source === t.id ? 'row--source' : ''}`}>
            <div className="row__body">
              <button type="button" className="btn row__main" onClick={() => onLoad(t)}>
                {t.label}
                {t.id === loadedTrackId ? ' · w edytorze' : ''}
                {/* aria-hidden: dodatek wizualny — nazwa wiersza (i „ · w edytorze") zostaje bez zmian
                    dla czytnika i dla e2e, które klika po dostępnej nazwie (np. sequence.spec.js T3,
                    gdzie ten sam Tor wybiera się po kolei dla P#1 i P#2). */}
                {holders(t.id).length > 0 && (
                  <span className="row__meta" aria-hidden="true">
                    {holders(t.id).join(', ')}
                  </span>
                )}
              </button>
              {rel.links(t.id)}
            </div>
            <button
              type="button"
              className="btn btn--sm btn--fit"
              onClick={() => onToFigure(t)}
              title="Nowa Figura 1-way z tego Toru"
            >
              → Figura
            </button>
            <button
              type="button"
              className="btn btn--icon"
              title="Usuń tor"
              aria-label={`Usuń tor ${t.label}`}
              onClick={() => confirmDelete(`tor "${t.label}"`) && onDelete(t.id)}
            >
              &times;
            </button>
          </div>
        ))}
      </div>
      {tracks.length === 0 && <p className="panel__note">Brak zapisanych torów.</p>}
    </section>
  );
}
