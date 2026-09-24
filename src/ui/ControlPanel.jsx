// src/ui/ControlPanel.jsx
import { useEffect, useRef } from 'react';
import { CHAMBER } from '../scene/dimensions.js';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SavedSequences } from './SavedSequences.jsx';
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
  // Grupy zamiast płaskiej listy — każda odpowiada jednej sekcji panelu
  // niżej (Pozycja / Odtwarzanie / Formacja). Reszta funkcji (JSX ciała)
  // zostaje nietknięta: nazwy pól są te same co dawne propsy, tylko
  // dekonstrukcja jest teraz zagnieżdżona. Grupowanie, nie Context — nie
  // zakłada niczego o kształcie danych, który dopiero ustali sesja
  // planistyczna Sekwencji (docs/plan.md). Kamera wyjechała na listwę paska
  // toru (`CameraStrip`), wiatr do zakładki „Pozycja ciała" (`WindSection`)
  // — sesja 2026-09-22.
  poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave },
  trackProps: { tracks, onTrackSave, onTrackLoad, onTrackDelete, loadedTrackId, newOnly = false },
  formationProps: {
    tunedWaypointNumber,
    waypointCount,
    changed,
    allFlyers,
    formationCount,
    flyerColors,
    activeFlyer,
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

      <Fold id="section-sekwencja" title="Sekwencja" open>
        <SequenceEditor key={sequenceProps.editorKey} {...sequenceProps.editor} />
      </Fold>

      <Fold id="section-formacja" title="Figura" open={formationCount === 1}>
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
      </Fold>

      <Fold id="section-sekwencje" title="Sekwencje" open>
        <SavedSequences {...sequenceProps.saved} />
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

        {/*
          Klucz BEZ `pose.custom` — celowo. Jedyne przejście, w którym różni
          się tylko `custom`, to dolot katalogu z API podmieniający ten sam
          rekord na jego bazową kopię: remount w tym momencie zjadał tekst
          wpisywany w pierwszej sekundzie po starcie (i był źródłem flake'a
          e2e „zapisana pozycja..." — patrz handoff 2026-09-22).
        */}
        <SavePose
          key={[pose.id, pose.name, pose.category].join('|')}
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
          newOnly={newOnly}
        />
      </Fold>

      <p className="panel__hint">
        Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają
        waypoint &mdash; kulka nad waypointem zmienia jego wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}
