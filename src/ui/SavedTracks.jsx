import { useState } from 'react';
import { saveMode, slugTaken } from '../data/saveMode.js';
import { confirmDelete } from './confirmDelete.js';

/**
 * Zapisane tory: wczytanie, nazwanie i skasowanie.
 *
 * Bez tego ułożona figura ginęła razem z kartą. Wczytanie wchodzi w historię
 * edycji, więc Ctrl+Z wraca do toru sprzed kliknięcia.
 */
export function SavedTracks({ tracks, loadedTrackId, onSave, onLoad, onDelete, newOnly = false }) {
  const [name, setName] = useState('');
  // Zapis w toku blokuje przycisk: drugi klik przed odpowiedzią serwera
  // wysyłał drugi POST na ten sam slug.
  const [saving, setSaving] = useState(false);

  /*
   * Serwer robi upsert po nazwie, więc to ona decyduje, czy zapis nadpisze
   * istniejący tor. Bez tego przycisk mówił "Zapisz tor" także wtedy, gdy za
   * chwilę skasuje wczorajszą pracę. Nazwy nie czyścimy po zapisie: zapisany
   * tor jest od tej chwili wczytany, więc kolejne kliknięcie to aktualizacja.
   */
  // W kroku Sekwencji oryginału nie ruszamy (S3, spec ustalenie 10): tylko nowa nazwa.
  const mode = newOnly ? 'new' : name.trim() ? saveMode(name, tracks, loadedTrackId) : 'new';
  // Po kluczu serwera, nie po dosłownej nazwie: „tor a" trafia w slug „Tor A" i upsert nadpisałby oryginał.
  const taken = newOnly && Boolean(name.trim()) && slugTaken(name, tracks);
  const hit = tracks.find((t) => t.mine !== false && (t.label ?? '').trim() === name.trim());
  const LABEL = {
    new: newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  // Wczytanie wypełnia pole nazwą toru — inaczej domyślnym zachowaniem był duplikat.
  const load = (t) => {
    onLoad(t);
    setName(t.label);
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
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Zapisane tory</h3>

      {tracks.length > 0 && (
        <div className="panel__stack">
          {tracks.map((t) => (
            <div key={t.id} className="row">
              <button type="button" className="btn row__main" onClick={() => load(t)}>
                {t.label}
                {t.id === loadedTrackId ? ' · w edytorze' : ''}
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
      )}

      <input
        type="text"
        className="input"
        placeholder="np. Carving dwa obroty"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row">
        <button
          type="button"
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving || taken}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innego zapisanego toru — zapis go nadpisze'
              : undefined
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
      </div>
      {newOnly && (
        <p className="panel__note">
          W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.
          {taken ? ' Ta nazwa jest zajęta.' : ''}
        </p>
      )}
    </div>
  );
}
