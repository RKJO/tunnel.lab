import { useState } from 'react';
import { slugKey } from '../data/saveMode.js';
import { Kbd, hotkeyProps } from './Kbd.jsx';

/**
 * Zapis części karty „W edytorze” (pasek v2, A1–A8) — ten sam dla Pozycji i Toru.
 *
 * Dwie jawne drogi zamiast jednej zgadywanej z nazwy (serwer robi upsert po nazwie):
 *  - „Aktualizuj „X””: zawsze WCZYTANY własny rekord, pod jego nazwą — pole się nie liczy;
 *  - pole + „Zapisz nową / nowy tor”: nowy rekord z tego, co jest w edytorze; oryginał zostaje.
 * Wpisana nazwa, która trafia we własny rekord — także wczytany — mówi „Nadpisz „Y”” i pyta (A2).
 * Trafienie liczymy po kluczu serwera (`slugKey`, jak `slugTaken`), nie po dosłownej nazwie:
 * „e2e baza” trafia w slug „E2E baza” i upsert nadpisałby (i przemianował) oryginał bez pytania.
 * W kroku Sekwencji (`newOnly`) nie ma ani „Aktualizuj”, ani „Nadpisz” — zajęta nazwa blokuje
 * przycisk (A5).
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
  const key = slugKey(trimmed);
  const hit = trimmed ? records.find((r) => r.mine !== false && (slugKey(r.label ?? r.name ?? '') === key || r.id === key)) : null;
  const hitName = hit ? (hit.label ?? hit.name) : '';
  // Z pola nic nie aktualizuje się po cichu: trafienie, także we wczytany rekord, to „Nadpisz” z pytaniem.
  const mode = !trimmed || newOnly || !hit ? 'new' : 'overwrite';
  const taken = newOnly && Boolean(hit);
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
    run(trimmed, mode === 'overwrite' ? `Nadpisać ${labels.noun} „${hitName}”? Poprzedniej wersji nie da się odzyskać.` : null);
  };
  const main = (on) => (on ? { 'data-save': scope, ...hotkeyProps(hotkey) } : {});
  const newText = mode === 'overwrite' ? `Nadpisz „${hitName}”` : labels.create;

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
              ? `Ta nazwa to Twój zapis „${hitName}” — zapis go nadpisze`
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
