import { useState } from 'react';
import { saveMode, ownHit } from '../data/saveMode.js';
import { groupWarnings, warningText, flyersLabel, stepsWord, missingFigures } from './sequenceMode.js';
import { CODES } from '../anim/pool.js';

// Zaokrąglenie PRZED podziałem: 59,96 s to „1:00,0", nie „0:60,0".
const clock = (t) => {
  const r = Math.round(t * 10) / 10;
  return `${Math.floor(r / 60)}:${(r % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
};

/**
 * Panel Sekwencji (A2, E1–E2): lista kroków, ostrzeżenia, zapis. Pola
 * zaznaczonego kroku są w kolumnie edycji (spec, ustalenie 13) — lista zostaje
 * zwarta, żeby ostrzeżenia było widać bez przewijania 17 kroków.
 *
 * Nazwa i dyscypliny to stan formularza. Rodzic montuje panel z `key` = id
 * Sekwencji, więc „Nowa" i wczytanie innej czyszczą je same (E2).
 */
export function SequenceEditor({
  sequence,
  record = null,
  draftName = '',
  sequences = [],
  disciplines = [],
  baked = null,
  sel = 0,
  mode,
  figureOf,
  dirty = false,
  canRepeat = false,
  onSelect,
  onOpen = null,
  onWarning,
  onRepeat,
  onShowLibrary,
  onNew,
  onClose,
  onSave,
  cardCollapsed = false,
  onToggleCard,
}) {
  const [name, setName] = useState(record?.label ?? draftName);
  const [disc, setDisc] = useState(record?.disciplines ?? []);
  const [saving, setSaving] = useState(false);

  // Task 3 (uwaga właściciela): karta „W edytorze” Sekwencji dostaje to samo zwijanie co
  // biblioteka — nagłówek zostaje, treść ma `hidden`. Wspólny header dla obu gałęzi (pusta/pełna).
  const head = (
    <button type="button" className="panel__label sectionhead" aria-expanded={!cardCollapsed} onClick={onToggleCard}>
      Sekwencja w edytorze
    </button>
  );

  if (!sequence) {
    return (
      <div className="panel__section card">
        {head}
        <div className="panel__sectionbody" hidden={cardCollapsed}>
          <p className="panel__note">
            Żadna Sekwencja nie jest otwarta. Wczytaj zapisaną z listy „Sekwencje”, zacznij nową albo ułóż Speed
            Routine w „Generatorze rund” niżej.
          </p>
          <div className="panel__row">
            <button type="button" className="btn btn--sm" onClick={onNew}>
              Nowa sekwencja
            </button>
          </div>
        </div>
      </div>
    );
  }

  const n = sequence.steps.length;
  const inStep = mode === 'step';
  const trimmed = name.trim();
  const saveAs = trimmed ? saveMode(trimmed, sequences, sequence.id) : 'new';
  const hit = trimmed ? ownHit(trimmed, sequences) : null;
  const LABEL = {
    new: record?.mine === false ? 'Zapisz jako moją Sekwencję' : 'Zapisz Sekwencję', // spec, ustalenie 19
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };
  const rows = baked ? groupWarnings(baked.warnings) : [];
  const missing = baked ? missingFigures(baked.warnings) : [];
  const warnCount = (k) => rows.filter((r) => r.step === k && !r.info).length;
  const codeOf = (fig, st) => (fig ? fig.code || fig.label : `? ${st.figure}`);
  const toggleDisc = (slug) => setDisc((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

  const save = async () => {
    if (!trimmed || saving || !n || missing.length) return;
    if (
      saveAs === 'overwrite' &&
      !window.confirm(`Nadpisać Sekwencję „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave({ name: trimmed, disciplines: disc });
    } catch {
      // Błąd trafia do bannera w App.jsx — pola zostają do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel__section seq card">
      {head}
      <div className="panel__sectionbody" hidden={cardCollapsed}>
      <div className="seq__head">
        <p className="seq__name">{record?.label ?? 'Nowa Sekwencja'}</p>
        <p className="seq__meta">
          {sequence.count ? `${sequence.count}-way · ` : 'liczbę flyerów ustali pierwszy krok · '}
          {n} {stepsWord(n)} · {clock(baked?.duration ?? 0)}
          {dirty ? ' · niezapisana' : ''}
        </p>
      </div>

      <div className="panel__row">
        <button
          type="button"
          className="btn btn--sm"
          disabled={inStep}
          onClick={onShowLibrary}
          title={inStep ? 'Wróć do Sekwencji, żeby dodać krok' : 'Biblioteka Figur — „+” wstawia po zaznaczonym kroku'}
        >
          + Dodaj Figurę
        </button>
        <button
          type="button"
          className="btn btn--sm"
          disabled={inStep || !canRepeat}
          onClick={onRepeat}
          title={
            inStep
              ? 'Wróć do Sekwencji, żeby zmienić kolejność kroków'
              : canRepeat
                ? 'Runda, jej lustro, runda — wejście i wyjście zostają na brzegach'
                : 'Sekwencja ma już rundę w lustrze — ×3 robi się z jednej rundy'
          }
        >
          ×3 z lustrem w środku
        </button>
      </div>

      {n === 0 && (
        <p className="panel__note">
          Pusta Sekwencja. „+” przy Figurze wstawia krok; liczbę flyerów ustali pierwszy. Wejście i przejścia się
          doklejają, Snake, Vertical, Mixer i wyjście przypinają (📍).
        </p>
      )}

      <ol className="seq__steps" aria-label="Kroki sekwencji">
        {sequence.steps.map((st, k) => {
          const fig = figureOf(st.figure);
          const warn = warnCount(k);
          return (
            <li key={k}>
              <button
                type="button"
                className={`btn seq__step ${k === sel ? 'btn--on' : ''}`}
                aria-current={k === sel ? 'step' : undefined}
                onClick={() => onSelect(k)}
                onDoubleClick={onOpen ? () => onOpen(k) : undefined}
                title="Klik: zaznacz · dwuklik: otwórz"
              >
                <span className="seq__num">{k + 1}</span>{' '}
                {/* Spacja: nazwa dostępna wiersza to „2 S-1…", nie „2S-1…" (lokatory e2e, czytnik ekranu). */}
                <span className="seq__code">{codeOf(fig, st)}</span>
                <span className="seq__label">{fig ? (fig.code ? fig.label : '') : (CODES[st.figure]?.name ?? '')}</span>
                <span className="seq__badges">
                  {st.mirror && <span className="badge" title="w lustrze">⇋</span>}
                  {st.pinned && <span className="badge" title="przypięty — jak nagrany">📍</span>}
                  {st.rotate !== 0 && !st.pinned && !st.local && (
                    <span className="badge" title="obrót kroku">
                      {st.rotate > 0 ? '+' : ''}
                      {st.rotate}°
                    </span>
                  )}
                  {st.lead > 0 && (
                    <span className="badge" title="dolot">
                      +{String(st.lead).replace('.', ',')} s
                    </span>
                  )}
                  {st.local && (
                    <span className="badge badge--local" title="zmieniony tutaj">
                      ✎
                    </span>
                  )}
                  {warn > 0 && (
                    <span className="badge badge--warn" title="ostrzeżenia">
                      !{warn}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {rows.length > 0 && (
        <div className="panel__section">
          <h3 className="panel__label panel__label--sub">
            Ostrzeżenia {rows.filter((r) => !r.info).length} · informacje {rows.filter((r) => r.info).length}
          </h3>
          <div className="panel__stack">
            {rows.map((r) => {
              const st = sequence.steps[r.step];
              return (
                <button
                  key={`${r.step}|${r.kind}`}
                  type="button"
                  className={`btn warnrow ${r.info ? 'warnrow--info' : 'btn--warn'}`}
                  onClick={() => onWarning(r)}
                >
                  <span className="warnrow__step">
                    Krok {r.step + 1} · {st ? codeOf(figureOf(st.figure), st) : '?'}
                  </span>
                  <span className="warnrow__txt">{warningText(r)}</span>
                  {r.flyers.length > 0 && <span className="warnrow__fl">{flyersLabel(r.flyers)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="panel__section">
        <h3 className="panel__label panel__label--sub">Zapis sekwencji</h3>
        <input
          type="text"
          className="input"
          placeholder="np. Speed D2W: S-1 / V-3 / M-5"
          aria-label="Nazwa Sekwencji"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <div className="chips" role="group" aria-label="Dyscypliny Sekwencji">
          {disciplines.map((d) => (
            <button
              key={d.slug}
              type="button"
              className={`chip ${disc.includes(d.slug) ? 'chip--on' : ''}`}
              aria-pressed={disc.includes(d.slug)}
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
            className={`btn btn--sm ${saveAs === 'overwrite' ? 'btn--warn' : 'btn--primary'}`}
            disabled={!trimmed || saving || !n || missing.length > 0}
            onClick={save}
          >
            {saving ? 'Zapisywanie…' : LABEL[saveAs]}
          </button>
        </div>
        {missing.length > 0 && (
          <p className="panel__note">
            Zapis po uzupełnieniu Figur: {missing.join(', ')} — nagraj je albo usuń te kroki.
          </p>
        )}
        <div className="panel__row">
          <button type="button" className="btn btn--sm" onClick={onNew}>
            Nowa
          </button>
          <button type="button" className="btn btn--sm" onClick={onClose}>
            Zamknij sekwencję
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
