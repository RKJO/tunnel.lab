import { useState } from 'react';
import { saveMode, ownHit } from '../data/saveMode.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { CODES } from '../anim/pool.js';

/**
 * Figura w edytorze (pasek-boczny, Z3; w kodzie: formacje) — karta na górze kroku „Szyk" kolumny
 * edycji: Tory flyerów z ich stanem, nazwa, kod, grupa i zapis. Lista zapisanych Figur stoi w
 * bibliotece (`SavedFormations`). Trafienie nazwy liczy się wyłącznie wśród WŁASNYCH
 * (`mine !== false`) — cudzej Figury nie aktualizujesz, tylko kopiujesz (spec Sekwencji,
 * ustalenie 8).
 *
 * Pola startują z `draft` (wczytana Figura albo „→ Figura" z Toru); `EditColumn` kluczuje kartę
 * po `draft.n`, więc wczytanie z biblioteki wypełnia nazwę, kod i grupę — inaczej zapis tuż po
 * nim gubiłby kod i grupę (E5: to samo, co naprawia `useLibrary.saveFormation`).
 */
export function FigureCard({
  formations,
  draft,
  canSave,
  locked = false,
  loadedFormationId,
  onSave,
  flyerTracks = [],
  colors = [],
  onGoTrack,
}) {
  const [name, setName] = useState(draft.name);
  const [code, setCode] = useState(draft.code);
  const [group, setGroup] = useState(draft.group);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const mode = trimmed ? saveMode(name, formations, loadedFormationId) : 'new';
  const hit = trimmed ? ownHit(name, formations) : null;
  const loaded = formations.find((f) => f.id === loadedFormationId);
  const loadedName = loaded ? (loaded.code ? `${loaded.code} · ${loaded.label}` : loaded.label) : 'Nowa Figura';
  const LABEL = {
    // NIE „Zapisz nową…" — podciąg „Zapisz nową" to przycisk zapisu POZYCJI (e2e szuka po podciągu).
    // Wczytana cudza Figura zapisuje się jako własna (spec Sekwencji, ustalenie 19).
    new: loaded?.mine === false ? 'Zapisz jako moją Figurę' : 'Zapisz Figurę',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  const save = async () => {
    if (!trimmed || saving || !canSave || locked) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać Figurę „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      // Panel v3 (uwaga 5): Figura nie niesie już dyscyplin — zostają tylko na Sekwencji.
      // Serwer bez klucza `disciplines` zostawia to, co Figura miała wcześniej (bez migracji).
      await onSave({ name: trimmed, code: code.trim(), group });
    } catch {
      // Błąd (także 409 przy zmianie liczby flyerów) trafia do bannera w App.jsx — pola zostają do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card__part" id="card-figure" aria-label="Figura w edytorze">
      <div className="card__title">
        <span className="card__lvl">Figura</span>
        <p className="card__name" title={loadedName}>{loadedName}</p>
        {/* ponytail: bez „zmiany niezapisane" — zmian szyku nikt dziś nie śledzi (spec Z6). */}
        <span className="pill">{loaded ? 'z biblioteki' : 'niezapisana'}</span>
      </div>
      {locked ? (
        <p className="panel__note panel__note--lock">Otwarty jest krok Sekwencji — Figury nie zapisujesz z kroku.</p>
      ) : (
        <ul className="flyertracks" aria-label="Tory flyerów">
          {flyerTracks.map((t, i) => (
            <li key={i} className="flyertracks__row">
              <span className="flyertracks__dot" style={{ background: colors[i % colors.length] }} aria-hidden="true" />
              <span className="flyertracks__p">P#{i + 1}</span>
              <span className={`flyertracks__name ${t.label ? '' : 'flyertracks__name--none'}`}>
                {t.label ?? 'tor niezapisany'}
              </span>
              {t.label ? (
                <span className="flyertracks__state">{t.dirty ? 'zmiany' : 'zapisany'}</span>
              ) : (
                <button type="button" className="linkbtn" onClick={() => onGoTrack(i)}>
                  Zapisz w Torach ›
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <input
        type="text"
        className="input"
        placeholder="np. Diament czwórkowy"
        aria-label="Nazwa Figury"
        value={name}
        disabled={locked}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
      <div className="grid2">
        <input
          type="text"
          className="input"
          placeholder="Kod, np. S-1"
          aria-label="Kod Figury"
          list="figure-codes"
          value={code}
          disabled={locked}
          onChange={(e) => {
            setCode(e.target.value);
            // Kod z tabeli generatora (etap B, D15) ustawia grupę — rola kroku w rundzie wynika z kodu.
            const known = CODES[e.target.value.trim()];
            if (known) setGroup(known.group);
          }}
        />
        {/* `display: none` — nie zajmuje komórki siatki `.grid2`. */}
        <datalist id="figure-codes">
          {Object.entries(CODES).map(([c, { name }]) => (
            <option key={c} value={c}>
              {name}
            </option>
          ))}
        </datalist>
        <select
          className="input"
          aria-label="Grupa Figury"
          value={group}
          disabled={locked}
          onChange={(e) => setGroup(e.target.value)}
        >
          {FIGURE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {FIGURE_GROUP_LABELS[g]}
            </option>
          ))}
        </select>
      </div>
      <div className="panel__row">
        <button
          type="button"
          data-save
          className={`btn btn--sm btn--wide ${mode === 'overwrite' ? 'btn--warn' : 'btn--primary'}`}
          onClick={save}
          disabled={!trimmed || saving || !canSave || locked}
          title={
            locked
              ? 'Figury nie zapisujesz z kroku Sekwencji — wróć do Sekwencji'
              : !canSave
                ? 'Zapisz najpierw tor każdego flyera — Figura spina zapisane tory.'
                : mode === 'overwrite'
                  ? 'Nazwa należy do innej Twojej Figury — zapis ją nadpisze'
                  : LABEL[mode]
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
      </div>
      {!canSave && !locked && (
        <p className="panel__note">Figura spina zapisane Tory — zapisz najpierw tor każdego flyera.</p>
      )}
    </section>
  );
}
