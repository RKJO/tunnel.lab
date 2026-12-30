import { recordId } from '../data/relations.js';
import { SaveActions } from './SaveActions.jsx';

export const TRACK_STATUS = { new: 'niezapisany', dirty: 'zmiany', clean: 'bez zmian' };

/**
 * Karta Toru na górze kroku „Tor" kolumny edycji (pasek v2, J3) — kluczowana w `EditColumn` po
 * SLOCIE (`${flyerLabel}|${loadedTrackId}`), nie po samym montowaniu zakładki.
 * Bez tego pole nazwy trzymało tekst poprzedniego toru po „+ Nowy Tor z Pozycją"
 * (K1) albo po przełączeniu aktywnego flyera: przycisk
 * mówił „Aktualizuj"/„Nadpisz" dla toru, którego już nie ma w tym slocie, a
 * Ctrl+S cicho nadpisywał go świeżym 1-waypointowym torem (final review, I1).
 * Klucz zmienia się dokładnie wtedy, gdy slot naprawdę wskazuje na inny tor,
 * więc remount daje właściwy start bez ręcznego `setName` przy wczytaniu.
 * Od v2 pole nazwy jest tylko dla nowego Toru, a wczytany zapisuje „Aktualizuj „X”” (A1).
 */
export function TrackCard({ tracks, loadedTrackId, hiddenPoses, onSave, newOnly, status, onToFigure, onApprove = null, hotkey = false }) {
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
          {TRACK_STATUS[status]}
        </span>
        {loaded && <span className="row__meta">{recordId('tracks', loaded)}</span>}
      </div>
      <SaveActions
        scope="track"
        loaded={loaded && loaded.mine !== false ? loaded : null}
        records={tracks}
        hidden={hiddenPoses}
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
          {onApprove && (
            <button type="button" className="linkbtn" onClick={onApprove} title="Zatwierdzony szkic dalej nie jest na stronie. Zmiana lotu zdejmuje zatwierdzenie.">
              {loaded.approved ? '✓ Zatwierdzony (cofnij)' : 'Zatwierdź szkic'}
            </button>
          )}
        </div>
      )}
      {newOnly && (
        <p className="panel__note">W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.</p>
      )}
    </section>
  );
}

