// src/ui/ControlPanel.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHAMBER } from '../scene/dimensions.js';
import { buildGraph, related, usedBy, aliveFilter, visibleRows } from '../data/relations.js';
import { RelLinks, LibraryHead, FilterChip } from './Relations.jsx';
import { SavePose } from './SavePose.jsx';
import { PoseLibrary } from './PoseLibrary.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { PANEL_TABS } from './usePanelState.js';

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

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
 * Wszystkie cztery zakładki są zamontowane naraz (`hidden`, Z2), a zwinięcie to
 * klasa CSS (L2): wpisana nazwa przeżywa i przełączenie zakładki, i zwinięcie.
 * Na telefonie (≤720 px) panel to szuflada spod hamburgera, jak wcześniej — tam
 * `open` przełącza klasę, a zwijania do paska nie ma (CSS).
 */
export function ControlPanel({
  open,
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  dirty = {},
  poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave, changed = 0, where = '' },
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
    disciplines = [],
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
  const relFor = (level) => {
    const visible = filter ? related(graph, filter, level) : null;
    return {
      visible,
      source: filter?.level === level ? filter.id : null,
      links: (id) => <RelLinks graph={graph} level={level} id={id} onGo={go} />,
      head: (total, shown) => (
        <LibraryHead total={total} shown={shown} source={visible ? filter.level : null} onClear={() => setFilter(null)} />
      ),
    };
  };
  const rel = Object.fromEntries(PANEL_TABS.map(([id]) => [id, relFor(id)]));
  const counts = Object.fromEntries(PANEL_TABS.map(([id]) => [id, visibleRows(lists[id], rel[id].visible).length]));
  const filterSource = filter && lists[filter.level].find((r) => r.id === filter.id);
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: tab !== id,
  });

  // Z4: Ctrl+S (⌘S) = główny przycisk zapisu otwartej zakładki, z jego strażnikami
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
      document.querySelector(`#panel-${tab} [data-save]`)?.click();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab]);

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
            className={`panel__railtab ${tab === id ? 'panel__railtab--on' : ''}`}
            onClick={() => {
              onTabChange(id);
              onCollapsedChange(false);
            }}
          >
            {label}
            {dirty[id] && <Dot />}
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
          {PANEL_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`panel-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              className={`panel__tab ${tab === id ? 'panel__tab--on' : ''} ${rel[id].visible ? 'panel__tab--filtered' : ''}`}
              onClick={() => onTabChange(id)}
            >
              <span>{label}</span>
              <span className="panel__tabcount">
                {counts[id]}
                {dirty[id] && <Dot />}
              </span>
            </button>
          ))}
        </div>

        <div className="panel__body">
          <section {...panelFor('poses')}>
            {/* Klucz BEZ `pose.custom` — patrz historia pliku (flake „zapisana pozycja…", handoff 2026-09-22). */}
            <SavePose
              key={[pose.id, pose.name, pose.category].join('|')}
              pose={pose}
              poses={poses}
              onSave={onPoseSave}
              changed={changed}
              where={where}
              tracksCount={usedBy(graph, 'poses', pose.id)}
              onShowTracks={() => go('poses', pose.id, 'tracks')}
            />
            <PoseLibrary poses={poses} poseId={poseId} onPick={onPoseChange} onDelete={onPoseDelete} rel={rel.poses} />
          </section>

          <section {...panelFor('tracks')}>
            <SavedTracks
              tracks={tracks}
              loadedTrackId={loadedTrackId}
              onSave={onTrackSave}
              onLoad={onTrackLoad}
              onDelete={onTrackDelete}
              newOnly={newOnly}
              flyerLabel={flyerLabel}
              status={status}
              trackIds={trackIds}
              newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : null}
              onNewTrackIn={onNewTrackIn}
              onToFigure={onToFigure}
              rel={rel.tracks}
            />
          </section>

          <section {...panelFor('figures')}>
            <SavedFormations
              key={draftKey}
              initialName={draftName}
              formations={formations}
              disciplines={disciplines}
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
            />
          </section>

          <section {...panelFor('sequences')}>
            <SequenceEditor key={sequenceProps.editorKey} {...sequenceProps.editor} />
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
