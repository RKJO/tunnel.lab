import { useEffect, useRef, useState } from 'react';
import { ownHit } from '../data/saveMode.js';
import { Kbd, hotkeyProps } from './Kbd.jsx';

/**
 * Zapis karty Pozycji albo Toru w kolumnie edycji (pasek v2, A1–A8) — ten sam dla obu.
 *
 * Dwie jawne drogi zamiast jednej zgadywanej z nazwy (serwer robi upsert po nazwie):
 *  - „Aktualizuj „X””: zawsze WCZYTANY własny rekord, pod jego nazwą — pole się nie liczy;
 *  - pole + „Zapisz nową / nowy tor”: nowy rekord z tego, co jest w edytorze; oryginał zostaje.
 * Wpisana nazwa, która trafia we własny rekord — także wczytany — mówi „Nadpisz „Y”” i pyta (A2).
 * Trafienie liczymy po kluczu serwera (`ownHit`, jak `slugTaken`), nie po dosłownej nazwie:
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
 *
 * „Pokaż na stronie”: `want` to świadoma zmiana (null = nikt nie ruszał, zapis nie dotyka publikacji), a pole
 * pokazuje stan rekordu, w który trafi główny zapis. `hidden` to ukryte Pozycje Toru: serwer nie pokaże Toru
 * bez nich, więc każdą zaznacza się osobno (`reveal`). Niezapisany wybór znika z zamknięciem okienka —
 * inaczej późniejszy Ctrl+S publikowałby coś, czego już nie widać.
 */
export function SaveActions({ scope, loaded = null, records, hidden = [], onSave, labels, newOnly = false, hotkey = false }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [want, setWant] = useState(null);
  const [reveal, setReveal] = useState([]);
  const box = useRef(null);
  useEffect(() => {
    const menu = box.current?.closest('[popover]');
    const reset = (e) => {
      if (e.newState !== 'closed') return;
      setWant(null);
      setReveal([]);
    };
    menu?.addEventListener('toggle', reset);
    return () => menu?.removeEventListener('toggle', reset);
  }, []);
  const trimmed = name.trim();
  const update = newOnly ? null : loaded;
  const updateName = update ? (update.label ?? update.name) : '';
  const hit = trimmed ? ownHit(trimmed, records) : null;
  const hitName = hit ? (hit.label ?? hit.name) : '';
  // Z pola nic nie aktualizuje się po cichu: trafienie, także we wczytany rekord, to „Nadpisz” z pytaniem.
  const mode = !trimmed || newOnly || !hit ? 'new' : 'overwrite';
  const taken = newOnly && Boolean(hit);
  const mainIsNew = Boolean(trimmed) || !update;

  const target = mainIsNew ? hit : update;
  const shown = Boolean(target?.published);
  const on = want ?? shown;
  const chosen = on ? hidden.filter((p) => reveal.includes(p.id)).map((p) => p.id) : [];
  // Tor już widoczny zapisuje się zawsze; brakujące Pozycje blokują tylko świeże „Pokaż na stronie”.
  const blockedFor = (record) => want === true && !record?.published && chosen.length < hidden.length;

  const run = async (name, record, question) => {
    if (saving || blockedFor(record)) return;
    if (question && !window.confirm(question)) return;
    setSaving(true);
    try {
      await onSave(name, want === null && !chosen.length ? null : { on: want, reveal: chosen });
    } catch {
      // Baner i kopia awaryjna są w App — tu zostaje wpisana nazwa do ponowienia (A7).
    } finally {
      setSaving(false);
    }
  };
  const saveNew = () => {
    // `taken` też tu: Enter w polu omija wyłączony przycisk.
    if (!trimmed || taken) return;
    run(trimmed, hit, mode === 'overwrite' ? `Nadpisać ${labels.noun} „${hitName}”? Poprzedniej wersji nie da się odzyskać.` : null);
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
            disabled={saving || blockedFor(update)}
            onClick={() => run(updateName, update)}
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
          disabled={!trimmed || saving || taken || blockedFor(hit)}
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
      <div className="publish" ref={box}>
        <label>
          <input type="checkbox" checked={on} disabled={saving} onChange={(e) => setWant(e.target.checked)} />
          Pokaż na stronie
        </label>
        {on && hidden.length > 0 && (
          <fieldset>
            <legend>Ukryte pozycje w tym Torze. Zaznacz te, które też mają być widoczne:</legend>
            {hidden.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={reveal.includes(p.id)}
                  disabled={saving || p.foreign}
                  onChange={(e) => setReveal((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id)))}
                />
                {p.name}{p.foreign && ' (cudza, pokazuje ją jej autor)'}
              </label>
            ))}
          </fieldset>
        )}
        {blockedFor(target) && <p className="panel__note">Tor pokaże się na stronie dopiero ze wszystkimi swoimi pozycjami.</p>}
        {want === false && shown && <p className="panel__note">Zniknie ze strony razem z tym, co z niego korzysta.</p>}
      </div>
    </>
  );
}
