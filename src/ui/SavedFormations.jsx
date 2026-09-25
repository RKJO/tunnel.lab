import { useState } from 'react';
import { saveMode } from '../data/saveMode.js';
import { visibleRows } from '../data/relations.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { confirmDelete } from './confirmDelete.js';

const COUNTS = ['all', 1, 2, 4];

/**
 * Zakładka Figury (pasek-boczny, Z3; w kodzie: formacje). Na górze Figura w edytorze:
 * Tory flyerów z ich stanem, nazwa, kod, grupa, dyscypliny i zapis. Pod spodem
 * biblioteka z filtrami grupy i liczby flyerów, `{n}-way` w wierszu, „Kopiuj" przy
 * cudzych, × tylko przy własnych. Trafienie nazwy liczy się wyłącznie wśród WŁASNYCH
 * (`mine !== false`) — cudzej Figury nie aktualizujesz, tylko kopiujesz (spec Sekwencji,
 * ustalenie 8). „+" wstawia Figurę jako krok otwartej Sekwencji, po zaznaczonym kroku.
 */
export function SavedFormations({
  formations,
  initialName = '',
  disciplines = [],
  canSave,
  locked = false,
  loadedFormationId,
  onSave,
  onLoad,
  onDelete,
  onCopy,
  addToSequence = null,
  count = 1,
  flyerTracks = [],
  colors = [],
  onGoTrack,
  onGoSzyk,
  rel,
}) {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState('');
  const [group, setGroup] = useState('free');
  const [disc, setDisc] = useState([]);
  const [saving, setSaving] = useState(false);
  const [groupFilter, setGroupFilter] = useState('all');
  const [countFilter, setCountFilter] = useState('all');

  const trimmed = name.trim();
  const mode = trimmed ? saveMode(name, formations, loadedFormationId) : 'new';
  const hit = formations.find((f) => f.mine !== false && (f.label ?? '').trim() === trimmed);
  const loaded = formations.find((f) => f.id === loadedFormationId);
  const LABEL = {
    // NIE „Zapisz nową…" — podciąg „Zapisz nową" to przycisk zapisu POZYCJI (e2e szuka po podciągu).
    // Wczytana cudza Figura zapisuje się jako własna (spec Sekwencji, ustalenie 19).
    new: loaded?.mine === false ? 'Zapisz jako moją Figurę' : 'Zapisz Figurę',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  const shown = visibleRows(formations, rel.visible).filter(
    (f) => (groupFilter === 'all' || f.group === groupFilter) && (countFilter === 'all' || f.count === countFilter)
  );

  // Wczytanie wypełnia wszystkie pola rekordu — inaczej zapis tuż po nim gubiłby kod,
  // grupę i dyscypliny (E5: to samo, co naprawia `useLibrary.saveFormation`).
  const load = (f) => {
    onLoad(f);
    setName(f.label);
    setCode(f.code ?? '');
    setGroup(f.group ?? 'free');
    setDisc(f.disciplines ?? []);
  };
  const toggleDisc = (slug) => setDisc((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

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
      await onSave({ name: trimmed, code: code.trim(), group, disciplines: disc });
    } catch {
      // Błąd (także 409 przy zmianie liczby flyerów) trafia do bannera w App.jsx — pola zostają do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="panel__section card" aria-label="Figura w edytorze">
        <p className="panel__label">W edytorze · {count}-way</p>
        <div className="card__title">
          <p className="card__name">
            {loaded ? (loaded.code ? `${loaded.code} · ${loaded.label}` : loaded.label) : 'Nowa Figura'}
          </p>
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
            value={code}
            disabled={locked}
            onChange={(e) => setCode(e.target.value)}
          />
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
        <div className="chips" role="group" aria-label="Dyscypliny Figury">
          {disciplines.map((d) => (
            <button
              key={d.slug}
              type="button"
              className={`chip ${disc.includes(d.slug) ? 'chip--on' : ''}`}
              aria-pressed={disc.includes(d.slug)}
              disabled={locked}
              onClick={() => toggleDisc(d.slug)}
            >
              {d.name}
            </button>
          ))}
        </div>

        <div className="panel__row">
          <button
            type="button"
            data-save
            className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : 'btn--primary'}`}
            onClick={save}
            disabled={!trimmed || saving || !canSave || locked}
            title={
              locked
                ? 'Figury nie zapisujesz z kroku Sekwencji — wróć do Sekwencji'
                : !canSave
                  ? 'Zapisz najpierw tor każdego flyera — Figura spina zapisane tory.'
                  : mode === 'overwrite'
                    ? 'Nazwa należy do innej Twojej Figury — zapis ją nadpisze'
                    : undefined
            }
          >
            {saving ? 'Zapisywanie…' : LABEL[mode]}
          </button>
        </div>
        {!canSave && !locked && (
          <p className="panel__note">Figura spina zapisane Tory — zapisz najpierw tor każdego flyera.</p>
        )}
        <p className="panel__note">
          Szyk i opóźnienia ustawiasz w dolnym pasku, zakładka{' '}
          <button type="button" className="linkbtn" onClick={onGoSzyk}>
            Szyk
          </button>
          .
        </p>
      </section>

      <section className="panel__section" aria-label="Biblioteka Figur">
        {addToSequence && (
          <div className="strip">
            <span>„+” wstawia {addToSequence.where}</span>
            <button type="button" className="linkbtn" onClick={addToSequence.onBack}>
              Sekwencja ›
            </button>
          </div>
        )}
        {rel.head(formations.length, visibleRows(formations, rel.visible).length)}
        <div className="chips" role="group" aria-label="Filtr grupy">
          {['all', ...FIGURE_GROUPS].map((g) => (
            <button
              key={g}
              type="button"
              className={`chip ${groupFilter === g ? 'chip--on' : ''}`}
              aria-pressed={groupFilter === g}
              onClick={() => setGroupFilter(g)}
            >
              {g === 'all' ? 'Wszystkie' : FIGURE_GROUP_LABELS[g]}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Filtr liczby flyerów">
          {COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              className={`chip ${countFilter === c ? 'chip--on' : ''}`}
              aria-pressed={countFilter === c}
              onClick={() => setCountFilter(c)}
            >
              {c === 'all' ? 'Wszystkie' : `${c}-way`}
            </button>
          ))}
        </div>

        {shown.length > 0 && (
          <div className="panel__stack">
            {shown.map((f) => (
              <div key={f.id} className={`row ${rel.source === f.id ? 'row--source' : ''}`}>
                <div className="row__body">
                  <button type="button" className="btn row__main figrow" onClick={() => load(f)}>
                    <span className="figrow__label">
                      {f.code ? `${f.code} · ${f.label}` : f.label}
                      {f.id === loadedFormationId ? ' · w edytorze' : ''}
                    </span>
                    <span className="figrow__meta">
                      {f.count}-way · {FIGURE_GROUP_LABELS[f.group] ?? f.group}
                      {f.mine === false ? ' · katalog' : ''}
                    </span>
                  </button>
                  {rel.links(f.id)}
                </div>
                {addToSequence && (
                  <button
                    type="button"
                    className="btn btn--icon"
                    aria-label={`Dodaj ${f.label} do Sekwencji`}
                    title={addToSequence.titleFor(f)}
                    disabled={!addToSequence.canAdd(f)}
                    onClick={() => addToSequence.onAdd(f)}
                  >
                    +
                  </button>
                )}
                {f.mine === false ? (
                  <button type="button" className="btn btn--sm btn--fit" onClick={() => onCopy(f.id)}>
                    Kopiuj
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--icon"
                    title="Usuń Figurę"
                    aria-label={`Usuń Figurę ${f.label}`}
                    onClick={() => confirmDelete(`Figurę "${f.label}"`) && onDelete(f.id)}
                  >
                    &times;
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
