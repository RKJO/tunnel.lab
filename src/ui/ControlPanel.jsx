// src/ui/ControlPanel.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHAMBER } from '../scene/dimensions.js';
import { LEVELS, buildGraph, related, usedBy, aliveFilter, visibleRows } from '../data/relations.js';
import { groupByKind } from '../data/poseKinds.js';
import { RelCounts, LibraryHead, FilterChip } from './Relations.jsx';
import { SavePose } from './SavePose.jsx';
import { PoseLibrary } from './PoseLibrary.jsx';
import { TrackCard } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { PANEL_TABS, tabOf, hotPart, saveTarget } from './usePanelState.js';

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

// Poziomy danych na zakładce: wspólna niesie Pozycje i Tory (J1, J8).
const levelsOf = (id) => (id === 'tracks' ? ['poses', 'tracks'] : [id]);

// Nazwa rekordu w filtrze (R3), po poziomie.
const NAME = {
  poses: (r) => r.name,
  tracks: (r) => r.label,
  figures: (r) => (r.code ? `${r.code} · ${r.label}` : r.label),
  sequences: (r) => r.label,
};

/**
 * Panel boczny = dodawanie i zapis czterech poziomów w kolejności budowania
 * (docs/superpowers/specs/2026-09-24-pasek-boczny-design.md): Pozycje → Tory →
 * Figury → Sekwencje. Edycja mieszka w dolnym pasku (`TrackBar`, także „Szyk"),
 * tu jest to, co masz w edytorze, zapis i biblioteka.
 *
 * Zakładki są trzy (pasek v2, J1): Pozycje i Tory dzielą jedną — wspólna karta
 * „W edytorze" i jedna lista Pozycji z Torami pod nimi (panel v3, `PoseLibrary`). `tab` dalej
 * trzyma poziom (cztery), zakładkę daje `tabOf`. Wszystko jest zamontowane naraz (`hidden`, Z2),
 * a zwinięcie to klasa CSS (L2): wpisana nazwa przeżywa i przełączenie zakładki, i zwinięcie.
 * Na telefonie (≤720 px) panel to szuflada spod hamburgera, jak wcześniej — tam
 * `open` przełącza klasę, a zwijania do paska nie ma (CSS).
 */
export function ControlPanel({
  open,
  tab,
  barTab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  sections,
  onSectionToggle,
  dirty = {},
  poseProps: { pose, poses, kinds, poseId, onPoseChange, onPoseDelete, onPoseSave, changed = 0, where = '' },
  trackProps: {
    tracks,
    onTrackSave,
    onTrackLoad,
    onTrackDelete,
    loadedTrackId,
    newOnly = false,
    flyerLabel = null,
    status = 'new',
    trackIds = [],
    onNewTrackIn,
    onToFigure,
  },
  formationProps: {
    locked = false,
    onFormationCopy,
    addToSequence = null,
    formations,
    canSaveFormation,
    loadedFormationId,
    onFormationSave,
    onFormationLoad,
    onFormationDelete,
    count = 1,
    flyerTracks = [],
    colors = [],
    onGoTrack,
    onGoSzyk,
    draftName = '',
    draftKey = 0,
  },
  sequenceProps,
}) {
  const sequences = sequenceProps.saved.sequences;
  const lists = { poses, tracks, figures: formations, sequences };
  const graph = useMemo(() => buildGraph({ tracks, formations, sequences }), [tracks, formations, sequences]);
  // Filtr powiązań (R3, R5): stan panelu — nie historia, nie localStorage; na usunięty rekord sam znika.
  const [rawFilter, setFilter] = useState(null);
  const filter = aliveFilter(rawFilter, lists);
  const go = (level, id, to) => {
    setFilter({ level, id });
    onTabChange(to);
  };
  // Task 3 (uwaga właściciela): karta „W edytorze" i „Biblioteka" zwijane per zakładka, stan w
  // `tunnel.panel` (`usePanelState`, `sections`). `toggleSection` neguje to, co tam stoi.
  const toggleSection = (t, part) => onSectionToggle(t, part, !sections[t][part]);
  const relFor = (level) => {
    // Panel v3: filtr z Pozycji („Tory tej Pozycji ›”) zawęża wspólną listę do niej samej — `related`
    // dla tego samego poziomu daje `null` (wszystkie), a jej Tory i tak stoją pod nią.
    const own = filter?.level === 'poses' && level === 'poses';
    const visible = !filter ? null : own ? new Set([filter.id]) : related(graph, filter, level);
    const libTab = tabOf(level);
    return {
      visible,
      source: filter?.level === level ? filter.id : null,
      collapsed: sections[libTab].lib,
      counts: (id) => <RelCounts graph={graph} level={level} id={id} onGo={go} />,
      head: (total, shown) => (
        <LibraryHead
          total={total}
          shown={shown}
          source={visible ? filter.level : null}
          onClear={() => setFilter(null)}
          expanded={!sections[libTab].lib}
          onToggle={() => toggleSection(libTab, 'lib')}
        />
      ),
    };
  };
  const top = tabOf(tab);
  const rel = Object.fromEntries(LEVELS.map((id) => [id, relFor(id)]));
  const counts = Object.fromEntries(LEVELS.map((id) => [id, visibleRows(lists[id], rel[id].visible).length]));
  const filterSource = filter && lists[filter.level].find((r) => r.id === filter.id);
  // Chip kategorii (F1, F6): stan panelu, jak filtr powiązań. Kategoria, której już nikt nie ma, gaśnie sama.
  const [rawKind, setKind] = useState(null);
  const kindGroups = groupByKind(poses, kinds);
  const kind = kindGroups.some((g) => g.slug === rawKind) ? rawKind : null;
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: top !== id,
  });

  // Klucze części karty: zmiana = remount (świeże pole nazwy, patrz `TrackCard`). `kinds.length`
  // w kluczu Pozycji: lista z API przychodzi po `FALLBACK_KINDS`, a wybór kategorii liczy się przy montowaniu.
  // ponytail: długość, nie treść — lista z API tak długa jak zapasowa, ale z innym slugiem, zostawi
  // wybór z zapasowej do zmiany Pozycji; gdy admin zacznie podmieniać kategorie, kluczować po slugach.
  const keys = {
    pose: [pose.id, pose.name, pose.kind ?? '', kinds.length].join('|'),
    track: `${flyerLabel ?? ''}|${loadedTrackId ?? ''}`,
  };
  // Która część wspólnej karty ma fokus (J6): wygrywa z dolnym paskiem przy Ctrl+S i przy znaczku.
  // Trzymamy ją z kluczem, pod którym dostała fokus: zapis przemontowuje część, a React nie woła
  // `onBlur` przy odmontowaniu — bez klucza cel zostawał przyklejony do części bez fokusu.
  const [focused, setFocused] = useState(null);
  const focusedPart = focused && focused.key === keys[focused.part] ? focused.part : null;
  const hot = hotPart(barTab, focusedPart);
  const trackFocus = (e) => {
    const part = e.target.closest('#card-pose') ? 'pose' : e.target.closest('#card-track') ? 'track' : null;
    setFocused(part && { part, key: keys[part] });
  };
  const dropFocus = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null);
  };

  // Z4/J6: Ctrl+S (⌘S) = główny przycisk zapisu otwartej zakładki — we wspólnej części karty
  // z fokusem albo wskazanej przez dolny pasek (`saveTarget`) — z jego strażnikami
  // (wyłączony przycisk nie reaguje na `click()`, nadpisanie dalej pyta). Działa też przy
  // zwiniętym panelu — karta jest zamontowana. `preventDefault` zawsze: bez tego
  // przeglądarka otwiera „Zapisz stronę".
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      // Trzymanie Ctrl+S powtarza `keydown` (e.repeat) — bez tej strażniczki
      // każde powtórzenie po rozstrzygnięciu zapisu klikało przycisk od nowa
      // (kolejne PUT-y, ponowne pytanie o nadpisanie). `preventDefault` wyżej
      // zostaje bezwarunkowy: bez niego przeglądarka i tak otwiera „Zapisz stronę".
      if (e.repeat) return;
      document.querySelector(saveTarget(tab, barTab, focusedPart))?.click();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, barTab, focusedPart]);

  // Fokus po zwinięciu/rozwinięciu (M8, final review): klik chowa WŁASNY przycisk
  // razem z całą szyną/nagłówkiem (CSS), a fokus na znikającym elemencie uciekał do
  // <body> — użytkownik klawiatury tracił orientację. rAF, nie efekt: w tym samym
  // takcie co `onCollapsedChange` DOM jeszcze pokazuje starą klasę `panel--collapsed`
  // (React commituje po zakończeniu handlera), więc `.focus()` wprost by nic nie trafił.
  const expandBtnRef = useRef(null);
  const collapseBtnRef = useRef(null);

  return (
    <aside id="panel" className={`panel ${open ? 'panel--open' : ''} ${collapsed ? 'panel--collapsed' : ''}`}>
      <nav className="panel__rail" aria-label="Panel zwinięty">
        <button
          ref={expandBtnRef}
          type="button"
          className="btn btn--icon"
          onClick={() => {
            onCollapsedChange(false);
            requestAnimationFrame(() => collapseBtnRef.current?.focus());
          }}
          aria-label="Rozwiń panel"
          title="Rozwiń panel"
        >
          &raquo;
        </button>
        {PANEL_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`panel__railtab ${top === id ? 'panel__railtab--on' : ''}`}
            onClick={() => {
              onTabChange(id);
              onCollapsedChange(false);
            }}
          >
            {label}
            {levelsOf(id).some((l) => dirty[l]) && <Dot />}
          </button>
        ))}
      </nav>

      <div className="panel__full">
        <header className="panel__head">
          <div>
            <p className="panel__eyebrow">tunnel.lab</p>
            <h1 className="panel__title">
              Chamber <span className="panel__dims">&#8960; {(CHAMBER.radius * 2).toFixed(2).replace('.', ',')} m</span>
            </h1>
          </div>
          <button
            ref={collapseBtnRef}
            type="button"
            className="btn btn--icon panel__collapse"
            onClick={() => {
              onCollapsedChange(true);
              requestAnimationFrame(() => expandBtnRef.current?.focus());
            }}
            aria-label="Zwiń panel"
            title="Zwiń panel"
          >
            &laquo;
          </button>
        </header>

        {filter && (
          <FilterChip level={filter.level} name={NAME[filter.level](filterSource)} onClear={() => setFilter(null)} />
        )}

        <div className="panel__tabs" role="tablist" aria-label="Poziom">
          {PANEL_TABS.map(([id, label]) => {
            const levels = levelsOf(id);
            const filtered = levels.some((l) => rel[l].visible);
            const isDirty = levels.some((l) => dirty[l]);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`panel-tab-${id}`}
                aria-selected={top === id}
                aria-controls={`panel-${id}`}
                className={`panel__tab ${top === id ? 'panel__tab--on' : ''} ${filtered ? 'panel__tab--filtered' : ''}`}
                onClick={() => onTabChange(id)}
              >
                <span>{label}</span>
                <span className="panel__tabcount">
                  {/* J8: „n · m" dla oka, pełne zdanie dla czytnika (nazwa na generycznym span jest zakazana). */}
                  <span aria-hidden={id === 'tracks' || undefined}>{levels.map((l) => counts[l]).join(' · ')}</span>
                  {id === 'tracks' && <span className="sr-only">{`${counts.poses} Pozycji, ${counts.tracks} Torów`}</span>}
                  {isDirty && <Dot />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="panel__body">
          <section {...panelFor('tracks')}>
            {/* J3: jedna karta, dwie części — Pozycja u góry, Tor pod nią (Tor zawsze dotyczy tej Pozycji). */}
            <section className="panel__section card" aria-label="W edytorze" onFocus={trackFocus} onBlur={dropFocus}>
              <button
                type="button"
                className="panel__label sectionhead"
                aria-expanded={!sections.tracks.card}
                onClick={() => toggleSection('tracks', 'card')}
              >
                W edytorze{where ? ` · ${where}` : ''}
              </button>
              {/* Task 3: karta zwinięta ma `hidden`, nie odmontowana — Ctrl+S dalej klika `[data-save]`
                  w środku (jak przy zwiniętym panelu, Z4), a pola nie gubią wpisanej treści. */}
              <div className="panel__sectionbody" hidden={sections.tracks.card}>
                {/* Klucz BEZ `pose.custom` — patrz historia pliku (flake „zapisana pozycja…", handoff 2026-09-22). */}
                <SavePose
                  key={keys.pose}
                  pose={pose}
                  poses={poses}
                  kinds={kinds}
                  onSave={onPoseSave}
                  changed={changed}
                  tracksCount={usedBy(graph, 'poses', pose.id)}
                  onShowTracks={() => go('poses', pose.id, 'tracks')}
                  hotkey={hot === 'pose'}
                />
                <TrackCard
                  key={keys.track}
                  tracks={tracks}
                  loadedTrackId={loadedTrackId}
                  onSave={onTrackSave}
                  newOnly={newOnly}
                  status={status}
                  onToFigure={onToFigure}
                  hotkey={hot === 'track'}
                />
              </div>
            </section>

            <PoseLibrary
              poses={poses}
              tracks={tracks}
              graph={graph}
              kinds={kinds}
              kind={kind}
              onClearKind={() => setKind(null)}
              chips={
                /* D5: chipy raz, nad jedną listą — Pozycje po kategorii, Tory idą za swoją Pozycją.
                   Stoją w zwijanej treści biblioteki (`PoseLibrary`) — filtrują tylko jej wiersze. */
                <div className="chips" role="group" aria-label="Kategoria">
                  {kindGroups.map((g) => (
                    <button
                      key={g.slug}
                      type="button"
                      className={`chip ${kind === g.slug ? 'chip--on' : ''}`}
                      aria-pressed={kind === g.slug}
                      onClick={() => setKind(kind === g.slug ? null : g.slug)}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              }
              rel={rel.poses}
              tracksVisible={rel.tracks.visible}
              poseId={poseId}
              onPick={onPoseChange}
              onDelete={onPoseDelete}
              loadedTrackId={loadedTrackId}
              onLoad={onTrackLoad}
              onTrackDelete={onTrackDelete}
              onToFigure={onToFigure}
              newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : { id: pose.id, name: pose.name ?? pose.id }}
              onNewTrackIn={onNewTrackIn}
              trackIds={trackIds}
              colors={colors}
            />
          </section>

          <section {...panelFor('figures')}>
            <SavedFormations
              key={draftKey}
              initialName={draftName}
              formations={formations}
              canSave={canSaveFormation}
              locked={locked}
              loadedFormationId={loadedFormationId}
              onSave={onFormationSave}
              onLoad={onFormationLoad}
              onDelete={onFormationDelete}
              onCopy={onFormationCopy}
              addToSequence={addToSequence}
              count={count}
              flyerTracks={flyerTracks}
              colors={colors}
              onGoTrack={onGoTrack}
              onGoSzyk={onGoSzyk}
              rel={rel.figures}
              cardCollapsed={sections.figures.card}
              onToggleCard={() => toggleSection('figures', 'card')}
            />
          </section>

          <section {...panelFor('sequences')}>
            <SequenceEditor
              key={sequenceProps.editorKey}
              {...sequenceProps.editor}
              cardCollapsed={sections.sequences.card}
              onToggleCard={() => toggleSection('sequences', 'card')}
            />
            <SavedSequences {...sequenceProps.saved} rel={rel.sequences} />
          </section>

          <p className="panel__hint">
            Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają waypoint &mdash; kulka nad
            waypointem zmienia jego wysokość. Poza uchwytami: przeciąganie obraca scenę, scroll przybliża.
          </p>
        </div>
      </div>
    </aside>
  );
}
