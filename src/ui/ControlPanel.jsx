import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { CHAMBER } from '../scene/dimensions.js';
import { PoseTuner } from './PoseTuner.jsx';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { FlightPathSection } from './FlightPathSection.jsx';
import { AnimationSection } from './AnimationSection.jsx';
import { confirmDelete } from './confirmDelete.js';

/**
 * Sekcja zwijana.
 *
 * `<details>` zamiast stanu w Reakcie: przeglądarka pamięta otwarcie sama,
 * klawiatura działa bez naszej pomocy, a zwinięta sekcja w ogóle nie renderuje
 * dzieci — przy 27 suwakach to widać.
 */
function Fold({ id, title, open = false, children }) {
  return (
    <details id={id} className="fold" open={open}>
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}

/**
 * Panel sterowania. Cue'y pozycji są tu celowo widoczne obok modelu — to jest
 * ten sam tekst, którym mówisz na briefingu, i docelowo pochodzi z
 * 04-Knowledge/positions/ w vaulcie.
 */
export function ControlPanel({
  pose,
  poses,
  poseId,
  onPoseChange,
  onPoseDelete,
  onPoseSave,
  view,
  onViewChange,
  follow,
  onFollowToggle,
  showShell,
  onShellToggle,
  showCompetition,
  onCompetitionToggle,
  handles,
  onHandlesToggle,
  showPath,
  onPathToggle,
  clip,
  selectedKey,
  onKeySelect,
  onKeyMove,
  onKeyAdd,
  onKeyRemove,
  onLoopToggle,
  keyHeading,
  keyHeadingOwn,
  onKeyHeadingChange,
  onOrientationSpread,
  currentPoseName,
  onKeyPoseAssign,
  onKeyPoseClear,
  patterns,
  onPatternInsert,
  patternMode,
  onPatternModeChange,
  patternKeys,
  onPatternKeysChange,
  onKeySpread,
  onKeySpreadForward,
  tunedKeyNumber,
  keyCount,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  keyLimit,
  tracks,
  onTrackSave,
  onTrackLoad,
  onTrackDelete,
  loadedTrackId,
  limit,
  player,
  wind,
  onWindChange,
  changed,
  symmetric,
  onSymmetryToggle,
  allFlyers,
  onAllFlyersToggle,
  onAlignSides,
  onParamChange,
  onResetPose,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  formationCounts,
  formationCount,
  onFormationCountChange,
  flyerColors,
  activeFlyer,
  onFlyerSelect,
  flyerOffset,
  onFlyerOffsetChange,
  formations,
  canSaveFormation,
  onFormationSave,
  onFormationLoad,
  onFormationDelete,
}) {
  return (
    <aside className="panel">
      <header className="panel__head">
        <p className="panel__eyebrow">tunnel.lab</p>
        <h1 className="panel__title">Chamber</h1>
        <p className="panel__dims">
          Komora &#8960; {(CHAMBER.radius * 2).toFixed(2)} m &middot; średnica 1:1, rysowana do{' '}
          {CHAMBER.height} m
        </p>
      </header>

      {formationCount > 1 && (
        <p className="panel__note">
          Edytujesz: <strong>{allFlyers ? 'wszyscy naraz' : `Flyer ${activeFlyer + 1}`}</strong>
        </p>
      )}

      <Fold title="Formacja" open>
        <div className="panel__row">
          {formationCounts.map((n) => (
            <button
              key={n}
              type="button"
              className={`btn btn--sm ${n === formationCount ? 'btn--on' : ''}`}
              onClick={() => onFormationCountChange(n)}
            >
              {n}
            </button>
          ))}
        </div>

        {formationCount > 1 && (
          <>
            <h3 className="panel__label panel__label--sub">Flyer</h3>
            <div className="panel__row">
              {Array.from({ length: formationCount }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`btn btn--sm ${i === activeFlyer ? 'btn--on' : ''}`}
                  onClick={() => onFlyerSelect(i)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: '0.6em',
                      height: '0.6em',
                      borderRadius: '50%',
                      marginRight: '0.4em',
                      background: flyerColors[i % flyerColors.length],
                    }}
                  />
                  {i + 1}
                </button>
              ))}
              <button
                type="button"
                className={`btn btn--sm ${allFlyers ? 'btn--on' : ''}`}
                onClick={onAllFlyersToggle}
                title="Katalog, suwaki i chwytanie w scenie ustawiają tę samą pozę na wszystkich flyerach naraz"
              >
                Wszyscy naraz
              </button>
            </div>

            <h3 className="panel__label panel__label--sub">Miejsce w szyku</h3>
            <label className="tuner__row">
              <span className="tuner__name">Bok (x)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.x}
                onChange={(e) =>
                  onFlyerOffsetChange({ ...flyerOffset, x: parseFloat(e.target.value) || 0 })
                }
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Głąb (z)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.z}
                onChange={(e) =>
                  onFlyerOffsetChange({ ...flyerOffset, z: parseFloat(e.target.value) || 0 })
                }
              />
            </label>
          </>
        )}

        <SavedFormations
          formations={formations}
          canSave={canSaveFormation}
          onSave={onFormationSave}
          onLoad={onFormationLoad}
          onDelete={onFormationDelete}
        />
      </Fold>

      <Fold title="Pozycja" open>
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

        <SavePose
          key={[pose.id, pose.custom, pose.name, pose.category].join('|')}
          pose={pose}
          poses={poses}
          onSave={onPoseSave}
        />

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
      </Fold>

      <Fold title="Pozycja ciała" open>
      <PoseTuner
        pose={pose}
        changed={changed}
        tunedKeyNumber={tunedKeyNumber}
        keyCount={keyCount}
        symmetric={symmetric}
        onSymmetryToggle={onSymmetryToggle}
        onAlignSides={onAlignSides}
        onChange={onParamChange}
        onReset={onResetPose}
        onUndo={onUndo}
        onRedo={onRedo}
        canUndo={canUndo}
        canRedo={canRedo}
      />
      </Fold>

      <Fold title="Tor lotu" open>
      <FlightPathSection
        clip={clip}
        selectedKey={selectedKey}
        onSelect={onKeySelect}
        onMove={onKeyMove}
        onAdd={onKeyAdd}
        onRemove={onKeyRemove}
        onLoopToggle={onLoopToggle}
        keyHeading={keyHeading}
        keyHeadingOwn={keyHeadingOwn}
        onKeyHeadingChange={onKeyHeadingChange}
        onOrientationSpread={onOrientationSpread}
        currentPoseName={currentPoseName}
        onKeyPoseAssign={onKeyPoseAssign}
        onKeyPoseClear={onKeyPoseClear}
        patterns={patterns}
        onPatternInsert={onPatternInsert}
        patternMode={patternMode}
        onPatternModeChange={onPatternModeChange}
        patternKeys={patternKeys}
        onPatternKeysChange={onPatternKeysChange}
        onKeySpread={onKeySpread}
        onKeySpreadForward={onKeySpreadForward}
        trackSize={trackSize}
        onTrackScale={onTrackScale}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={onPatternPeriodChange}
        limit={limit}
        keyLimit={keyLimit}
      />
      </Fold>

      <Fold title="Odtwarzanie" open>
      <SavedTracks
        tracks={tracks}
        loadedTrackId={loadedTrackId}
        onSave={onTrackSave}
        onLoad={onTrackLoad}
        onDelete={onTrackDelete}
      />

      <AnimationSection clip={clip} player={player} />
      </Fold>

      <Fold title="Widok">
        <div className="panel__row">
          {Object.entries(VIEWS).map(([key, v]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
              onClick={() => onViewChange(key)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`btn btn--sm ${showCompetition ? 'btn--on' : ''}`}
          onClick={onCompetitionToggle}
          title="Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic"
        >
          {showCompetition ? 'Ukryj linie' : 'Pokaż linie'}
        </button>

        {/* Ujęcia sędziowskie mają sens tylko wtedy, gdy widać linie */}
        {showCompetition && (
          <div className="panel__row">
            {Object.entries(JUDGE_VIEWS).map(([key, v]) => (
              <button
                key={key}
                type="button"
                className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
                onClick={() => onViewChange(key)}
                title="Kamera na wysokości Ringu, wzdłuż linii — tak jak patrzy sędzia (FAI 4.3)"
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="panel__row">
          <button
            type="button"
            className={`btn btn--sm ${showShell ? 'btn--on' : ''}`}
            onClick={onShellToggle}
            title="Szyba, pierścienie, słupki i drzwi"
          >
            {showShell ? 'Ukryj szybę' : 'Pokaż szybę'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${handles ? 'btn--on' : ''}`}
            onClick={onHandlesToggle}
            title="Czerwone punkty na końcach kończyn — złap i przeciągnij"
          >
            {handles ? 'Ukryj uchwyty' : 'Pokaż uchwyty'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${showPath ? 'btn--on' : ''}`}
            onClick={onPathToggle}
            title="Linia toru, kropki klatek i pin wysokości"
          >
            {showPath ? 'Ukryj tor' : 'Pokaż tor'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${follow ? 'btn--on' : ''}`}
            onClick={onFollowToggle}
            disabled={view !== 'free'}
            title="Kamera jedzie za flyerem. Ujęcia sędziowskie muszą stać (FAI 4.3), więc działa tylko w widoku swobodnym."
          >
            Śledź flyera
          </button>
        </div>

        <h3 className="panel__label panel__label--sub">Wiatr</h3>
        <label className="tuner__row">
          <span className="tuner__name">
            Drgania w wietrze <em>{Math.round(wind * 100)}%</em>
          </span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={wind}
            onChange={(e) => onWindChange(parseFloat(e.target.value))}
          />
        </label>
        <p className="panel__note">
          Drgania to mikrokorekty ciała, nie przelot. Zero = model stoi spokojnie.
          Działają też w locie — bez nich carving wygląda jak jazda po szynie.
        </p>
      </Fold>

      <p className="panel__hint">
        Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają
        klatkę &mdash; kulka nad klatką zmienia jej wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}
