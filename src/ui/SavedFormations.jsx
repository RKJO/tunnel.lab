import { useState } from 'react';
import { saveMode, ownHit } from '../data/saveMode.js';
import { visibleRows } from '../data/relations.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { confirmDelete } from './confirmDelete.js';
import { ColHead, CopyIcon, NoMatch } from './Relations.jsx';
import { FORMATION_COUNTS } from '../scene/formations.js';

// Figura spoza `FIGURE_GROUPS` (dziś nie zdarza się) trafia do „Dowolna" — grupowanie nie gubi wiersza.
const groupOf = (f) => (FIGURE_GROUPS.includes(f.group) ? f.group : 'free');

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
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [countFilter, setCountFilter] = useState(null);

  const trimmed = name.trim();
  const mode = trimmed ? saveMode(name, formations, loadedFormationId) : 'new';
  const hit = trimmed ? ownHit(name, formations) : null;
  const loaded = formations.find((f) => f.id === loadedFormationId);
  const LABEL = {
    // NIE „Zapisz nową…" — podciąg „Zapisz nową" to przycisk zapisu POZYCJI (e2e szuka po podciągu).
    // Wczytana cudza Figura zapisuje się jako własna (spec Sekwencji, ustalenie 19).
    new: loaded?.mine === false ? 'Zapisz jako moją Figurę' : 'Zapisz Figurę',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(formations, rel.visible);
  const shown = inFilter
    .filter((f) => groupFilter === 'all' || groupOf(f) === groupFilter)
    .filter((f) => countFilter === null || f.count === countFilter)
    .filter((f) => !q || `${f.code ?? ''} ${f.label}`.toLowerCase().includes(q));
  const clearable = q || groupFilter !== 'all' || countFilter !== null;
  const clearFilters = () => {
    setQuery('');
    setGroupFilter('all');
    setCountFilter(null);
  };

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
        {rel.head(formations.length, inFilter.length)}
        <input
          type="search"
          className="input"
          placeholder="Szukaj Figury (nazwa albo kod)"
          aria-label="Szukaj Figury"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="toolbar">
          <select className="input input--sm" aria-label="Filtr grupy" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
            <option value="all">Wszystkie grupy</option>
            {FIGURE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {FIGURE_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
          <div className="seg" role="group" aria-label="Filtr liczby flyerów">
            <span className="seg__lbl" aria-hidden="true">way</span>
            {FORMATION_COUNTS.map((c) => (
              <button
                key={c}
                type="button"
                className={`seg__btn ${countFilter === c ? 'seg__btn--on' : ''}`}
                aria-pressed={countFilter === c}
                aria-label={`${c}-way`}
                onClick={() => setCountFilter(countFilter === c ? null : c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <ColHead level="figures" actions={addToSequence ? 2 : 1} />

        {shown.length > 0 && (
          <div className="panel__stack">
            {FIGURE_GROUPS.map((g) => {
              const rows = shown.filter((f) => groupOf(f) === g);
              if (rows.length === 0) return null;
              return (
                <div key={g} className="libgroup" role="group" aria-label={FIGURE_GROUP_LABELS[g]}>
                  <p className="libgroup__h">
                    {FIGURE_GROUP_LABELS[g]} · {rows.length}
                  </p>
                  {rows.map((f) => (
                    <div key={f.id} className={`row ${f.id === loadedFormationId ? 'row--on' : ''} ${rel.source === f.id ? 'row--source' : ''}`}>
                      <button type="button" className="btn row__main" title={f.code ? `${f.code} · ${f.label}` : f.label} onClick={() => load(f)}>
                        <span className="row__name">
                          {f.code && <span className="row__code">{f.code} · </span>}
                          {f.label}
                        </span>
                        {f.id === loadedFormationId && <span className="sr-only"> · w edytorze</span>}
                        <span className="row__meta"> {f.count}-way</span>
                      </button>
                      {rel.counts(f.id)}
                      {addToSequence && (
                        <button
                          type="button"
                          className="btn btn--icon row__act row__act--add"
                          aria-label={`Dodaj ${f.label} do Sekwencji`}
                          title={addToSequence.titleFor(f)}
                          disabled={!addToSequence.canAdd(f)}
                          onClick={() => addToSequence.onAdd(f)}
                        >
                          +
                        </button>
                      )}
                      {f.mine === false ? (
                        <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Figurę ${f.label}`} title="Kopiuj do siebie" onClick={() => onCopy(f.id)}>
                          <CopyIcon />
                        </button>
                      ) : (
                        <button type="button" className="btn btn--icon row__act" title="Usuń Figurę" aria-label={`Usuń Figurę ${f.label}`} onClick={() => confirmDelete(`Figurę "${f.label}"`) && onDelete(f.id)}>
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
        {shown.length === 0 && clearable && <NoMatch onClear={clearFilters} label="Wyczyść filtry" />}
      </section>
    </>
  );
}
