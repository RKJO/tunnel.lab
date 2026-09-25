import { useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';
import { SaveActions } from './SaveActions.jsx';
import { ColHead } from './Relations.jsx';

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
 * Biblioteka Torów we wspólnej zakładce (pasek v2, J4; kartę składa `ControlPanel`): wiersz w
 * jednej linii — nazwa, „‹Poz”, „Fig›”, „→” (nowa Figura 1-way) i × (W1–W8). Filtr powiązań,
 * chip kategorii (`kindTracks`: Set id albo `null`) i szukajka łączą się przez AND (F4).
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
  kindTracks = null,
  onClearKind,
  colors = [],
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(tracks, rel.visible);
  const shown = visibleRows(inFilter, kindTracks).filter((t) => !q || (t.label ?? '').toLowerCase().includes(q));
  // Przy formacji: numery flyerów, którzy mają ten Tor w edytorze (Z3) — kropki w ich kolorach.
  const holders = (id) => (trackIds.length > 1 ? trackIds.flatMap((x, i) => (x === id ? [i] : [])) : []);

  return (
    <section className="panel__section" aria-label="Biblioteka torów">
      {rel.head(tracks.length, inFilter.length)}
      {/* J9: zawsze — z Pozycją z filtra powiązań albo z Pozycją zaznaczonego waypointu. */}
      <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
        + Nowy Tor z „{newTrackIn.name}”
      </button>
      {tracks.length > 0 && (
        <>
          <input
            type="search"
            className="input"
            placeholder="Szukaj toru"
            aria-label="Szukaj toru"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ColHead level="tracks" actions={2} />
        </>
      )}
      <div className="panel__stack">
        {shown.map((t) => {
          const who = holders(t.id);
          return (
            <div
              key={t.id}
              className={`row ${t.id === loadedTrackId ? 'row--on' : ''} ${rel.source === t.id ? 'row--source' : ''}`}
            >
              <button type="button" className="btn row__main" title={t.label} onClick={() => onLoad(t)}>
                <span className="row__name">{t.label}</span>
                {t.id === loadedTrackId && <span className="sr-only"> · w edytorze</span>}
                {/* aria-hidden: nazwa dostępna wiersza zostaje „X” / „X · w edytorze” dla czytnika i dla
                    e2e, które klika po niej (np. sequence.spec.js T3: ten sam Tor dla P#1 i P#2). */}
                {who.length > 0 && (
                  <span className="row__dots" aria-hidden="true" title={who.map((i) => `P#${i + 1}`).join(', ')}>
                    {who.map((i) => (
                      <span key={i} className="row__dot" style={{ background: colors[i % colors.length] }} />
                    ))}
                  </span>
                )}
              </button>
              {rel.counts(t.id)}
              <button
                type="button"
                className="btn btn--icon row__act"
                onClick={() => onToFigure(t)}
                aria-label={`Figura z Toru „${t.label}”`}
                title="→ Figura: nowa Figura 1-way z tego Toru"
              >
                →
              </button>
              <button
                type="button"
                className="btn btn--icon row__act"
                title="Usuń tor"
                aria-label={`Usuń tor ${t.label}`}
                onClick={() => confirmDelete(`tor "${t.label}"`) && onDelete(t.id)}
              >
                &times;
              </button>
            </div>
          );
        })}
      </div>
      {tracks.length === 0 && <p className="panel__note">Brak zapisanych torów.</p>}
      {tracks.length > 0 && shown.length === 0 && (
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
    </section>
  );
}
