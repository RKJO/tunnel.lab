import { useState } from 'react';
import { CATEGORIES } from '../poses/schema.js';
import { saveMode } from '../data/saveMode.js';
import { exportPoseSource } from '../poses/store.js';
import { changesLabel } from './PoseTuner.jsx';
import { Kbd, hotkeyProps } from './Kbd.jsx';

/**
 * Część Pozycji we wspólnej karcie „W edytorze" (pasek v2, J3): pozycja zaznaczonego
 * waypointu, ile kątów w niej ruszono, nazwa, kategoria i zapis. Nagłówek karty
 * („W edytorze · waypoint k/N") składa `ControlPanel`. `hotkey`: tu celuje Ctrl+S (J7).
 *
 * Zapis idzie do bazy; "Eksportuj plik" daje gotową treść do wklejenia
 * w poses/<kategoria>/ — dopiero tam pozycja staje się wersjonowana w repo.
 */
export function SavePose({ pose, poses, onSave, changed = 0, tracksCount = 0, onShowTracks, hotkey = false }) {
  /*
   * Wybranie pozycji z katalogu wypełnia pole jej nazwą, więc poprawienie
   * istniejącej pozycji jest domyślnym zachowaniem, a nie przypadkiem trafionym
   * przez wpisanie tej samej nazwy. Reset idzie przez `key` na komponencie
   * (id, nazwa, kategoria) — suwaki tych pól nie ruszają, więc wpisany tekst
   * nie jest zjadany, a pierwszy render nie pokazuje nazwy poprzedniej pozycji.
   */
  const [name, setName] = useState(pose.custom ? pose.name : '');
  const [category, setCategory] = useState(pose.category);
  const [exported, setExported] = useState(false);
  // Jak w SavedTracks: zapis w toku blokuje przycisk przed podwójnym POST-em.
  const [saving, setSaving] = useState(false);

  /*
   * Zapis jest upsertem po nazwie (patrz `saveMode`), więc przycisk musi
   * powiedzieć, czy aktualizuje oglądaną pozycję, czy nadpisze inną.
   */
  const loadedId = pose.custom ? pose.id : null;
  const mode = name.trim() ? saveMode(name, poses, loadedId) : 'new';
  const hit = poses.find((p) => p.mine !== false && (p.name ?? '').trim() === name.trim());
  const LABEL = {
    new: 'Zapisz nową',
    update: 'Aktualizuj',
    overwrite: `Nadpisz „${hit?.name ?? ''}”`,
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać pozycję „${hit.name}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed, category);
    } catch {
      // Baner z kopią awaryjną ustawia `savePose` w App — tu wystarczy nie
      // przepuścić nieobsłużonej obietnicy, tak jak w zapisie toru.
    } finally {
      setSaving(false);
    }
  };

  const exportFile = async () => {
    const text = exportPoseSource(pose);
    try {
      await navigator.clipboard.writeText(text);
      setExported('ok');
    } catch {
      console.log(text);
      setExported('fail');
    }
    setTimeout(() => setExported(false), 1600);
  };

  return (
    <section className="card__part" id="card-pose" aria-label="Pozycja w edytorze">
      <div className="card__title">
        <span className="card__lvl">Pozycja</span>
        <p className="card__name" title={pose.name ?? pose.id}>{pose.name ?? pose.id}</p>
        <span className={`pill ${changed ? 'pill--dirty' : ''}`}>{changed ? changesLabel(changed) : 'bez zmian'}</span>
      </div>

      <input
        type="text"
        className="input"
        placeholder="np. Sit fly, Back fly, Forward"
        aria-label="Nazwa pozycji"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row" role="group" aria-label="Kategoria">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn btn--sm ${c === category ? 'btn--on' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="panel__row">
        <button
          type="button"
          data-save
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : hotkey ? 'btn--primary' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving}
          title={mode === 'overwrite' ? 'Nazwa należy do innej zapisanej pozycji — zapis ją nadpisze' : undefined}
          {...hotkeyProps(hotkey)}
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
        {hotkey && <Kbd />}
        <button type="button" className="btn btn--sm" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>

      {tracksCount > 0 ? (
        <button type="button" className="linkbtn" onClick={onShowTracks}>
          Tory tej Pozycji ({tracksCount}) ›
        </button>
      ) : (
        <p className="panel__note">Ta Pozycja nie jest jeszcze w żadnym Torze.</p>
      )}

      {pose.cues.length > 0 && (
        <details className="card__more">
          <summary className="panel__label">Cue&rsquo;y · {pose.cues.length}</summary>
          <ul className="cues">
            {pose.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
