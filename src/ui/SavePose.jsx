import { useState } from 'react';
import { CATEGORIES } from '../poses/schema.js';
import { saveMode } from '../data/saveMode.js';
import { exportPoseSource } from '../poses/store.js';

/**
 * Nazwanie i zapisanie ułożonej pozycji.
 *
 * Zapis idzie do localStorage (przetrwa odświeżenie), ale to brudnopis.
 * "Eksportuj plik" daje gotową treść do wklejenia w poses/<kategoria>/ —
 * dopiero tam pozycja staje się trwała i wersjonowana.
 */
export function SavePose({ pose, poses, onSave }) {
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
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Zapisz pozycję</h3>

      <input
        type="text"
        className="input"
        placeholder="np. Sit fly, Back fly, Forward"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row">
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
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innej zapisanej pozycji — zapis ją nadpisze'
              : undefined
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
        <button type="button" className="btn btn--sm" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>
    </div>
  );
}
