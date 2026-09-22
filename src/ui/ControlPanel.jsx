// src/ui/ControlPanel.jsx
import { useEffect, useRef } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { CHAMBER } from '../scene/dimensions.js';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { StatusBar } from './StatusBar.jsx';
import { QuickNav } from './QuickNav.jsx';
import { confirmDelete } from './confirmDelete.js';

/**
 * Sekcja zwijana.
 *
 * `<details>` zamiast stanu w Reakcie: przeglądarka pamięta otwarcie sama,
 * klawiatura działa bez naszej pomocy, a zwinięta sekcja w ogóle nie renderuje
 * dzieci — przy 27 suwakach to widać. `id` daje `QuickNav` cel do przewinięcia.
 *
 * `open` to tylko wartość STARTOWA, ustawiana raz przy montowaniu przez
 * `ref`, nie przez atrybut JSX — inaczej React przywraca ją na każdym
 * renderze, w którym jej wyliczenie się zmienia (np. `open={count === 1}`
 * zwija sekcję dokładnie w momencie przełączenia na formację), gasząc
 * decyzję użytkownika o rozwinięciu/zwinięciu, którą przeglądarka miała
 * pamiętać sama.
 */
function Fold({ id, title, open = false, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.open = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko przy montowaniu, `open` dalej pilnuje sam <details>
  }, []);
  return (
    <details id={id} ref={ref} className="fold">
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}

/**
 * Panel boczny = BIBLIOTEKA: co mam zapisane. Katalog pozycji, zapisane Tory,
 * zapisane Formacje, ustawienia widoku. Cue'y pozycji są tu celowo widoczne
 * obok modelu — to jest ten sam tekst, którym mówisz na briefingu, i docelowo
 * pochodzi z 04-Knowledge/positions/ w vaulcie.
 *
 * Aktywna edycja przeniosła się STĄD do paska pod sceną (`TrackBar`, zakładki
 * Pozycja ciała / Tor / Waypoint): najpierw tor i waypoint, teraz także strojenie ciała
 * — 27 suwaków `PoseTuner` nie mieściło się w 300 px panelu i zmuszało do
 * przewijania, żeby dojść do czegokolwiek innego
 * (docs/superpowers/specs/2026-09-16-panel-waypoint-design.md).
 */
export function ControlPanel({
  open,
  // 4 grupy zamiast płaskiej listy — każda odpowiada jednej sekcji panelu
  // niżej (Pozycja / Odtwarzanie / Widok / Formacja). Reszta funkcji (JSX
  // ciała, 300+ linii) zostaje nietknięta: nazwy pól są te same co dawne
  // propsy, tylko dekonstrukcja jest teraz zagnieżdżona. Grupowanie, nie
  // Context — nie zakłada niczego o kształcie danych, który dopiero ustali
  // sesja planistyczna Sekwencji (docs/plan.md).
  poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave },
  trackProps: { tracks, onTrackSave, onTrackLoad, onTrackDelete, loadedTrackId },
  viewProps: {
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
    wind,
    onWindChange,
  },
  formationProps: {
    tunedWaypointNumber,
    waypointCount,
    changed,
    allFlyers,
    onAllFlyersToggle,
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
    loadedFormationId,
    onFormationSave,
    onFormationLoad,
    onFormationDelete,
  },
}) {
  return (
    /*
     * `open` działa wyłącznie na telefonie (patrz media query w tokens.css):
     * tam panel jest szufladą spod hamburgera, na dużym ekranie stoi zawsze.
     * Klasa zamiast warunkowego renderowania, bo zamknięty panel ma pamiętać,
     * które sekcje były rozwinięte.
     */
    <aside id="panel" className={`panel ${open ? 'panel--open' : ''}`}>
      <header className="panel__head">
        <p className="panel__eyebrow">tunnel.lab</p>
        <h1 className="panel__title">Chamber</h1>
        <p className="panel__dims">
          Komora &#8960; {(CHAMBER.radius * 2).toFixed(2)} m &middot; średnica 1:1, rysowana do{' '}
          {CHAMBER.height} m
        </p>
      </header>

      <StatusBar
        activeFlyer={activeFlyer}
        allFlyers={allFlyers}
        formationCount={formationCount}
        flyerColors={flyerColors}
        tunedWaypointNumber={tunedWaypointNumber}
        waypointCount={waypointCount}
        changed={changed}
      />
      <QuickNav />

      <Fold id="section-formacja" title="Formacja" open={formationCount === 1}>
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
          loadedFormationId={loadedFormationId}
          onSave={onFormationSave}
          onLoad={onFormationLoad}
          onDelete={onFormationDelete}
        />
      </Fold>

      <Fold id="section-pozycja" title="Pozycja" open>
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

      <Fold id="section-gra" title="Odtwarzanie" open>
        <SavedTracks
          tracks={tracks}
          loadedTrackId={loadedTrackId}
          onSave={onTrackSave}
          onLoad={onTrackLoad}
          onDelete={onTrackDelete}
        />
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

        {showCompetition && (
          <div className="panel__row">
            {Object.entries(JUDGE_VIEWS).map(([key, v]) => (
              <button
                key={key}
                type="button"
                className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
                onClick={() => onViewChange(key)}
                title="Kamera na wysokości Ringu, na płaszczyźnie prostopadłej do ocenianej linii — tak jak patrzy sędzia (FAI 4.3)"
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
            title="Linia toru, kropki waypointów i pin wysokości"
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
        waypoint &mdash; kulka nad waypointem zmienia jego wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}
