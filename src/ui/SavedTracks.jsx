import { useState } from 'react';
import { saveMode, slugTaken } from '../data/saveMode.js';
import { visibleRows } from '../data/relations.js';
import { confirmDelete } from './confirmDelete.js';

const STATUS = { new: 'niezapisany', dirty: 'zmiany niezapisane', clean: 'bez zmian' };

/**
 * Karta „W edytorze" — osobny komponent, kluczowany w `SavedTracks` niżej po
 * SLOCIE (`${flyerLabel}|${loadedTrackId}`), nie po samym montowaniu zakładki.
 * Bez tego pole nazwy trzymało tekst poprzedniego toru po „+ Nowy Tor z Pozycją"
 * (K1) albo po przełączeniu aktywnego flyera („Zapisz w Torach ›"): przycisk
 * mówił „Aktualizuj"/„Nadpisz" dla toru, którego już nie ma w tym slocie, a
 * Ctrl+S cicho nadpisywał go świeżym 1-waypointowym torem (final review, I1).
 * Klucz zmienia się dokładnie wtedy, gdy slot naprawdę wskazuje na inny tor,
 * więc remount z `useState(loaded?.label ?? '')` daje właściwy start bez
 * ręcznego `setName` przy wczytaniu.
 */
function TrackCard({ tracks, loadedTrackId, onSave, newOnly, flyerLabel, status, onToFigure }) {
  const loaded = tracks.find((t) => t.id === loadedTrackId);
  const [name, setName] = useState(loaded?.label ?? '');
  // Zapis w toku blokuje przycisk: drugi klik przed odpowiedzią serwera
  // wysyłał drugi POST na ten sam slug.
  const [saving, setSaving] = useState(false);

  /*
   * Serwer robi upsert po nazwie, więc to ona decyduje, czy zapis nadpisze
   * istniejący tor. Nazwy nie czyścimy po zapisie: zapisany tor jest od tej
   * chwili wczytany, więc kolejne kliknięcie to aktualizacja.
   */
  // W kroku Sekwencji oryginału nie ruszamy (S3, spec Sekwencji ustalenie 10): tylko nowa nazwa.
  const mode = newOnly ? 'new' : name.trim() ? saveMode(name, tracks, loadedTrackId) : 'new';
  // Po kluczu serwera, nie po dosłownej nazwie: „tor a" trafia w slug „Tor A" i upsert nadpisałby oryginał.
  const taken = newOnly && Boolean(name.trim()) && slugTaken(name, tracks);
  const hit = tracks.find((t) => t.mine !== false && (t.label ?? '').trim() === name.trim());
  const LABEL = {
    new: newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  // Czekamy na zapis, zanim cokolwiek zmienimy: `onSave` rzuca przy nieudanym
  // zapisie (banner w App.jsx go pokazuje), a czyste pole przy fiasku
  // czytałoby się jak sukces, którego nie było.
  const save = async () => {
    const trimmed = name.trim();
    // `taken` też tu: Enter w polu omija wyłączony przycisk, a upsert po nazwie nadpisałby oryginał.
    if (!trimmed || saving || taken) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać tor „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
    } catch {
      // Błąd już trafił do bannera przez stan w App.jsx — tu nic więcej
      // nie robimy, tylko zostawiamy wpisaną nazwę do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel__section card" aria-label="Tor w edytorze">
      <p className="panel__label">W edytorze · {flyerLabel ? `Tor flyera ${flyerLabel}` : 'Tor'}</p>
      <div className="card__title">
        <p className="card__name">{loaded?.label ?? 'Nowy tor'}</p>
        <span className={`pill ${status === 'clean' ? '' : 'pill--dirty'}`}>{STATUS[status]}</span>
      </div>
      <input
        type="text"
        className="input"
        placeholder="np. Carving dwa obroty"
        aria-label="Nazwa toru"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
      <div className="panel__row">
        <button
          type="button"
          data-save
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving || taken}
          title={mode === 'overwrite' ? 'Nazwa należy do innego zapisanego toru — zapis go nadpisze' : undefined}
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
        {loaded && status === 'clean' && !newOnly && (
          <button type="button" className="btn btn--sm" onClick={() => onToFigure(loaded)} title="Nowa Figura 1-way z tego Toru">
            → Figura
          </button>
        )}
      </div>
      {newOnly && (
        <p className="panel__note">
          W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.
          {taken ? ' Ta nazwa jest zajęta.' : ''}
        </p>
      )}
    </section>
  );
}

/**
 * Zakładka Tory (pasek-boczny, Z3): na górze Tor aktywnego flyera i jego zapis,
 * pod spodem biblioteka. Wczytanie wchodzi w historię edycji, więc Ctrl+Z wraca
 * do toru sprzed kliknięcia.
 */
export function SavedTracks({
  tracks,
  loadedTrackId,
  onSave,
  onLoad,
  onDelete,
  newOnly = false,
  flyerLabel = null,
  status = 'new',
  trackIds = [],
  newTrackIn = null,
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
    <>
      <TrackCard
        key={`${flyerLabel ?? ''}|${loadedTrackId ?? ''}`}
        tracks={tracks}
        loadedTrackId={loadedTrackId}
        onSave={onSave}
        newOnly={newOnly}
        flyerLabel={flyerLabel}
        status={status}
        onToFigure={onToFigure}
      />

      <section className="panel__section" aria-label="Biblioteka torów">
        {rel.head(tracks.length, inFilter.length)}
        {newTrackIn && (
          <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
            + Nowy Tor z „{newTrackIn.name}”
          </button>
        )}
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
    </>
  );
}
