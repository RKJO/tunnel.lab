import { useState } from 'react';
import { saveMode } from '../data/saveMode.js';
import { confirmDelete } from './confirmDelete.js';

/**
 * Zapisane formacje: wczytanie, nazwanie i skasowanie.
 *
 * Ten sam kształt co `SavedTracks.jsx` — formacja jest droższym artefaktem niż
 * pojedynczy tor (spina N torów referencjami), ale zapisuje się i wczytuje tak
 * samo.
 */
export function SavedFormations({ formations, canSave, loadedFormationId, onSave, onLoad, onDelete }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const mode = name.trim() ? saveMode(name, formations, loadedFormationId) : 'new';
  const hit = formations.find((f) => (f.label ?? '').trim() === name.trim());
  const LABEL = {
    // NIE "Zapisz nową formację" — to jako podciąg zawiera "Zapisz nową",
    // czyli dokładną etykietę przycisku zapisu POZYCJI (SavePose.jsx). E2E
    // szuka przycisku po nazwie (podciąg, Playwright), więc dwa przyciski
    // z tym samym podciągiem łamią test wyszukujący ten drugi (zaobserwowane:
    // "zapisana pozycja wchodzi do katalogu i daje się usunąć" łapało oba).
    new: 'Zapisz formację',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  // Wypełnia pole nazwą wczytanej formacji — inaczej `mode` zostawał "new"
  // (pole nazwy puste), a kolejny zapis pod TĄ SAMĄ formacją tworzył
  // duplikat zamiast pokazać "Aktualizuj". Ten sam wzorzec co `SavedTracks`.
  const load = (f) => {
    onLoad(f);
    setName(f.label);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving || !canSave) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać formację „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
      setName('');
    } catch {
      // Błąd trafia do bannera w App.jsx — pole zostaje wypełnione do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Zapisane formacje</h3>

      {formations.length > 0 && (
        <div className="panel__stack">
          {formations.map((f) => (
            <div key={f.id} className="row">
              <button type="button" className="btn row__main" onClick={() => load(f)}>
                {f.label}
              </button>
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń formację"
                aria-label={`Usuń formację ${f.label}`}
                onClick={() => confirmDelete(`formację "${f.label}"`) && onDelete(f.id)}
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
        placeholder="np. Diament czwórkowy"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row">
        <button
          type="button"
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving || !canSave}
          title={
            !canSave
              ? 'Zapisz najpierw tor każdego flyera formacji — formacja spina zapisane tory.'
              : mode === 'overwrite'
                ? 'Nazwa należy do innej zapisanej formacji — zapis ją nadpisze'
                : undefined
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
      </div>
      {!canSave && (
        <p className="panel__note">
          Zapisz najpierw tor każdego flyera (zakładka flyera → „Zapisz nowy tor”), dopiero
          potem formację, która ich używa.
        </p>
      )}
    </div>
  );
}
