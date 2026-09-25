import { useState } from 'react';
import { saveMode, slugTaken } from '../data/saveMode.js';
import { Kbd, hotkeyProps } from './Kbd.jsx';

/**
 * Zapis części karty „W edytorze” (pasek v2, A1–A8) — ten sam dla Pozycji i Toru.
 *
 * Dwie jawne drogi zamiast jednej zgadywanej z nazwy (serwer robi upsert po nazwie):
 *  - „Aktualizuj „X””: zawsze WCZYTANY własny rekord, pod jego nazwą — pole się nie liczy;
 *  - pole + „Zapisz nową / nowy tor”: nowy rekord z tego, co jest w edytorze; oryginał zostaje.
 * Wpisana nazwa innego własnego rekordu dalej mówi „Nadpisz „Y”” i pyta (A2). W kroku Sekwencji
 * (`newOnly`) nie ma ani „Aktualizuj”, ani „Nadpisz” — zajęta nazwa blokuje przycisk (A5).
 *
 * Główny zapis (`data-save`, cel Ctrl+S): przycisk nowego, gdy w polu coś jest — wpisana nazwa
 * to zamiar nowego — a inaczej „Aktualizuj” (A6).
 *
 * Wołający kluczuje rodzica po wczytanym rekordzie (`key`), więc po zapisie nowego pole
 * startuje puste, a „Aktualizuj” wskazuje nowy rekord (A8). Błąd I1 z v1 — Ctrl+S nadpisujący
 * Tor po nazwie, która została w polu — nie ma tu jak wrócić: aktualizacja nie czyta pola.
 */
export function SaveActions({ scope, loaded = null, records, onSave, labels, newOnly = false, hotkey = false }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const update = newOnly ? null : loaded;
  const updateName = update ? (update.label ?? update.name) : '';
  const mode = trimmed && !newOnly ? saveMode(name, records, update?.id ?? null) : 'new';
  const hit = records.find((r) => r.mine !== false && (r.label ?? r.name ?? '').trim() === trimmed);
  // Po kluczu serwera, nie po dosłownej nazwie: „tor a" trafia w slug „Tor A" i upsert nadpisałby oryginał.
  const taken = newOnly && Boolean(trimmed) && slugTaken(name, records);
  const mainIsNew = Boolean(trimmed) || !update;

  const run = async (target, question) => {
    if (saving) return;
    if (question && !window.confirm(question)) return;
    setSaving(true);
    try {
      await onSave(target);
    } catch {
      // Baner i kopia awaryjna są w App — tu zostaje wpisana nazwa do ponowienia (A7).
    } finally {
      setSaving(false);
    }
  };
  const saveNew = () => {
    // `taken` też tu: Enter w polu omija wyłączony przycisk.
    if (!trimmed || taken) return;
    const other = hit?.label ?? hit?.name;
    run(trimmed, mode === 'overwrite' ? `Nadpisać ${labels.noun} „${other}”? Poprzedniej wersji nie da się odzyskać.` : null);
  };
  const main = (on) => (on ? { 'data-save': scope, ...hotkeyProps(hotkey) } : {});
  // Własna nazwa wczytanego w polu (`update`) zostaje przy etykiecie nowego: dwa „Aktualizuj „X””
  // naraz myliłyby — tytuł mówi, że upsert zaktualizuje wczytany.
  const newText = mode === 'overwrite' ? `Nadpisz „${hit.label ?? hit.name}”` : labels.create;

  return (
    <>
      {update && (
        <div className="savebar">
          <button
            type="button"
            {...main(!mainIsNew)}
            className={`btn btn--sm btn--wide ${hotkey && !mainIsNew ? 'btn--primary' : ''}`}
            disabled={saving}
            onClick={() => run(updateName)}
            title={`Zapisuje zmiany w „${updateName}”`}
          >
            {saving ? 'Zapisywanie…' : `Aktualizuj „${updateName}”`}
          </button>
          {hotkey && !mainIsNew && <Kbd />}
        </div>
      )}
      <div className="savebar">
        <input
          type="text"
          className="input"
          aria-label={labels.field}
          placeholder={labels.placeholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveNew()}
        />
        <button
          type="button"
          {...main(mainIsNew)}
          className={`btn btn--sm btn--fit ${mode === 'overwrite' ? 'btn--warn' : hotkey && mainIsNew ? 'btn--primary' : ''}`}
          disabled={!trimmed || saving || taken}
          onClick={saveNew}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innego Twojego zapisu — zapis go nadpisze'
              : mode === 'update'
                ? `To nazwa wczytanego „${updateName}” — zapis go zaktualizuje`
                : update
                  ? `Nowy zapis na bazie „${updateName}” — oryginał zostaje bez zmian`
                  : undefined
          }
        >
          {saving ? 'Zapisywanie…' : newText}
        </button>
        {hotkey && mainIsNew && <Kbd />}
      </div>
      {taken && <p className="panel__note">Ta nazwa jest zajęta.</p>}
    </>
  );
}
