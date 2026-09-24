// src/ui/ControlPanel.jsx
import { CHAMBER } from '../scene/dimensions.js';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { confirmDelete } from './confirmDelete.js';
import { PANEL_TABS } from './usePanelState.js';

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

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
  poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave },
  trackProps: { tracks, onTrackSave, onTrackLoad, onTrackDelete, loadedTrackId, newOnly = false },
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
  },
  sequenceProps,
}) {
  const counts = {
    poses: poses.length,
    tracks: tracks.length,
    figures: formations.length,
    sequences: sequenceProps.saved.sequences.length,
  };
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: tab !== id,
  });

  return (
    <aside id="panel" className={`panel ${open ? 'panel--open' : ''} ${collapsed ? 'panel--collapsed' : ''}`}>
      <nav className="panel__rail" aria-label="Panel zwinięty">
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onCollapsedChange(false)}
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
              Chamber <span className="panel__dims">&#8960; {(CHAMBER.radius * 2).toFixed(2)} m</span>
            </h1>
          </div>
          <button
            type="button"
            className="btn btn--icon panel__collapse"
            onClick={() => onCollapsedChange(true)}
            aria-label="Zwiń panel"
            title="Zwiń panel"
          >
            &laquo;
          </button>
        </header>

        <div className="panel__tabs" role="tablist" aria-label="Poziom">
          {PANEL_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`panel-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              className={`panel__tab ${tab === id ? 'panel__tab--on' : ''}`}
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
            {/*
              Klucz BEZ `pose.custom` — celowo. Jedyne przejście, w którym różni
              się tylko `custom`, to dolot katalogu z API podmieniający ten sam
              rekord na jego bazową kopię: remount w tym momencie zjadał tekst
              wpisywany w pierwszej sekundzie po starcie (i był źródłem flake'a
              e2e „zapisana pozycja..." — patrz handoff 2026-09-22).
            */}
            <SavePose key={[pose.id, pose.name, pose.category].join('|')} pose={pose} poses={poses} onSave={onPoseSave} />
            {pose.cues.length > 0 && (
              <div className="panel__section">
                <h3 className="panel__label panel__label--sub">Cue&rsquo;y</h3>
                <ul className="cues">
                  {pose.cues.map((cue) => (
                    <li key={cue}>{cue}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="panel__stack">
              {poses.map((p) => (
                <div key={p.id} className="row">
                  <button
                    type="button"
                    className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                    onClick={() => onPoseChange(p.id)}
                  >
                    {p.name}
                  </button>
                  {p.custom && (
                    <button
                      type="button"
                      className="btn btn--icon"
                      title="Usuń pozycję"
                      aria-label={`Usuń pozycję ${p.name}`}
                      onClick={() => confirmDelete(`pozycję "${p.name}"`) && onPoseDelete(p.id)}
                    >
                      &times;
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section {...panelFor('tracks')}>
            <SavedTracks
              tracks={tracks}
              loadedTrackId={loadedTrackId}
              onSave={onTrackSave}
              onLoad={onTrackLoad}
              onDelete={onTrackDelete}
              newOnly={newOnly}
            />
          </section>

          <section {...panelFor('figures')}>
            {locked && (
              <p className="panel__note panel__note--lock">
                Otwarty jest krok Sekwencji — Figury nie zapisujesz z kroku. Szyk i opóźnienia są w dolnym pasku,
                zakładka „Szyk”.
              </p>
            )}
            <SavedFormations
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
            />
          </section>

          <section {...panelFor('sequences')}>
            <SequenceEditor key={sequenceProps.editorKey} {...sequenceProps.editor} />
            <SavedSequences {...sequenceProps.saved} />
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
