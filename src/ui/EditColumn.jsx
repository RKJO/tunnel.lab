import { useEffect, useState } from 'react';
import { clipDuration } from '../anim/clip.js';
import { PoseTuner } from './PoseTuner.jsx';
import { TrackTab } from './TrackTab.jsx';
import { WaypointTab } from './WaypointTab.jsx';
import { WindSection } from './WindSection.jsx';
import { SavePose } from './SavePose.jsx';
import { TrackCard } from './TrackCard.jsx';
import { FigureCard } from './FigureCard.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SequenceSummary, StepFields } from './SequenceBar.jsx';
import { SzykTab, FlyerSwitch } from './SzykTab.jsx';
import { hotPart, saveTarget } from './usePanelState.js';

/**
 * Kolumna edycji po prawej stronie sceny — jedna z trzech stref studia (układ 2026-10-12:
 * biblioteka | scena z playerem | edycja). Wcześniej to samo siedziało w pasku „Tor lotu" na całą
 * szerokość POD sceną: zabierał jej wysokość, a komora jest wysoka, nie szeroka.
 *
 * Podział idzie wzdłuż pytania „co właśnie edytuję":
 *
 *   Pozycja ciała — karta Pozycji (nazwa, kategoria, zapis), strojenie stawów (`PoseTuner`), wiatr
 *   Tor           — karta Toru (nazwa, zapis, „→ Figura"), wzorce, wielkość, czas, pętla: rzeczy
 *                   zmieniające CAŁĄ trasę
 *   Waypoint      — przypisanie pozy, x/z/wysokość, kurs: JEDEN punkt toru
 *   Szyk          — karta Figury (nazwa, kod, grupa, zapis), liczba flyerów, miejsce w szyku,
 *                   opóźnienia, „Za liderem"
 *
 * W widoku Sekwencji zamiast zakładek stoją pola zaznaczonego kroku i edytor Sekwencji (kroki,
 * ostrzeżenia, zapis). Biblioteka (`ControlPanel`) to samo przeglądanie; player (oś czasu,
 * odtwarzanie) i listwa widoku mają własne miejsca przy scenie (`PlayerBar`, `CameraStrip`) —
 * zwinięcie kolumny nie zabiera kontroli nad czasem ani kamerą.
 *
 * Karty zapisu są zamontowane zawsze, a poza własnym krokiem tylko schowane (`hidden`): wpisana
 * nazwa przeżywa zmianę kroku, a Ctrl+S dosięga karty także z innego kroku — tak jak wtedy, gdy
 * stały w bibliotece (Z4). Ctrl+S klika główny przycisk zapisu karty wskazanej przez `saveTarget`:
 * zakładka biblioteki, krok kolumny i fokus w karcie Pozycji albo Toru (J6).
 *
 * Zakładka i zwinięcie są stanem `App.jsx`, nie tutejszym: chwyt uchwytu w scenie ma przełączyć
 * zakładkę (waypoint → „Waypoint", kończyna → „Pozycja ciała"), a „→ Figura" z karty Toru —
 * przejść do „Szyk". Na telefonie (≤720 px) kolumny nie ma wcale — `App` jej nie
 * renderuje w trybie „tylko podgląd".
 */
const TABS = [
  ['cialo', 'Pozycja ciała'],
  ['tor', 'Tor'],
  ['waypoint', 'Waypoint'],
  ['szyk', 'Szyk'],
];

export function EditColumn({
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  // Pierwsze dotknięcie kolumny (wskaźnik albo fokus z klawiatury) — `App` zwija wtedy bibliotekę
  // (poza widokiem Sekwencji). Link do biblioteki rozwija ją dopiero z kliknięcia, po tym zwinięciu.
  onEditStart,
  // Zakładka biblioteki (`tabOf`) — z krokiem kolumny i fokusem wskazuje kartę, którą zapisze Ctrl+S.
  libraryTab,
  // Widok Sekwencji (A2, P1): pola kroku zamiast zakładek edytora.
  sequenceBar = null,
  // Karty zapisu: Pozycja (`poseProps`), Tor (`trackProps`), Figura (`formationProps`) i otwarta
  // Sekwencja (`sequenceProps`) — te same grupy, które z `App` dostaje biblioteka.
  poseProps: { poses, kinds, onPoseSave, tracksCount, onShowTracks },
  trackProps: { tracks, loadedTrackId, onTrackSave, newOnly, flyerLabel, status, onToFigure },
  formationProps: { formations, draft, canSaveFormation, locked, loadedFormationId, onFormationSave, flyerTracks, colors, onGoTrack },
  sequenceProps,
  // Zakładka „Szyk" i przełącznik flyera nad zakładkami (pasek-boczny, B1–B2).
  szykProps,
  flyerSwitch = null,
  wind,
  onWindChange,
  clip,
  selectedWaypoint,
  player,
  // Zakładka „Pozycja ciała" — wprost do `PoseTuner`.
  pose,
  changed,
  symmetric,
  onSymmetryToggle,
  onAlignSides,
  onParamChange,
  onResetPose,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  // Reszta należy do zakładek „Tor" i „Waypoint" — obie biorą z niej to, czego
  // potrzebują, a nazwy propsów są wspólne z `App.jsx`, więc nic się nie tłumaczy.
  ...rest
}) {
  // Odstęp „Za liderem" (zakładka „Szyk") — ustawienie akcji, nie dana Figury (dane to
  // `dt` flyerów). Żyje tu, nie w `SzykTab`: kolumna jest zawsze zamontowana, `SzykTab`
  // tylko przy `tab === 'szyk'`, więc lokalny stan resetowałby się przy każdym powrocie
  // do zakładki (fix round 1, kontroler).
  const [leaderDelta, setLeaderDelta] = useState(0.8);
  const duration = clipDuration(clip);
  const time = clip.waypoints[selectedWaypoint]?.t ?? 0;

  // Klucze kart: zmiana = remount (świeże pole nazwy, patrz `TrackCard`). `kinds.length` w kluczu
  // Pozycji: lista z API przychodzi po `FALLBACK_KINDS`, a wybór kategorii liczy się przy montowaniu.
  // ponytail: długość, nie treść — lista z API tak długa jak zapasowa, ale z innym slugiem, zostawi
  // wybór z zapasowej do zmiany Pozycji; gdy admin zacznie podmieniać kategorie, kluczować po slugach.
  const keys = {
    pose: [pose.id, pose.name, pose.kind ?? '', kinds.length].join('|'),
    track: `${flyerLabel ?? ''}|${loadedTrackId ?? ''}`,
  };
  // Która karta (Pozycji albo Toru) ma fokus (J6): wygrywa z krokiem kolumny przy Ctrl+S i przy znaczku.
  // Trzymamy ją z kluczem, pod którym dostała fokus: zapis przemontowuje kartę, a React nie woła
  // `onBlur` przy odmontowaniu — bez klucza cel zostawał przyklejony do karty bez fokusu.
  const [focused, setFocused] = useState(null);
  const focusedPart = focused && focused.key === keys[focused.part] ? focused.part : null;
  const hot = hotPart(tab, focusedPart);
  const trackFocus = (e) => {
    const part = e.target.closest('#card-pose') ? 'pose' : e.target.closest('#card-track') ? 'track' : null;
    setFocused(part && { part, key: keys[part] });
  };
  const dropFocus = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null);
  };

  // Z4/J6: Ctrl+S (⌘S) = główny przycisk zapisu wskazanej karty, z jego strażnikami (wyłączony
  // przycisk nie reaguje na `click()`, nadpisanie dalej pyta). Działa też przy zwiniętej kolumnie
  // i z kroku, w którym karty nie widać — jest zamontowana. W widoku Sekwencji kart Pozycji, Toru
  // i Figury nie ma w drzewie, więc nic się nie zapisuje. `preventDefault` zawsze: bez tego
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
      document.querySelector(saveTarget(libraryTab, tab, focusedPart))?.click();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [libraryTab, tab, focusedPart]);

  return (
    <aside
      id="editor"
      className={`editor ${collapsed ? 'editor--collapsed' : ''}`}
      aria-label="Edycja"
      onPointerDown={onEditStart}
      onFocus={onEditStart}
    >
      <div className="editor__head">
        {/*
          JEDEN przycisk na oba stany, zawsze w drzewie: po zwinięciu zostaje z niego cała
          szyna, więc fokus nie ma dokąd uciec (panel boczny ma dwa przyciski i musi go
          przenosić ręcznie). Reszta kolumny chowa się w CSS i zostaje zamontowana —
          otwarta grupa suwaków przeżywa zwinięcie.
        */}
        <button
          type="button"
          className="btn btn--icon editor__toggle"
          onClick={() => onCollapsedChange(!collapsed)}
          title={collapsed ? 'Rozwiń edycję' : 'Zwiń edycję'}
          aria-label={collapsed ? 'Rozwiń edycję' : 'Zwiń edycję'}
        >
          {collapsed ? '«' : '»'}
        </button>
        <h2 className="editor__title">{sequenceBar ? 'Sekwencja' : 'Edycja'}</h2>
        {sequenceBar ? (
          <SequenceSummary baked={sequenceBar.baked} player={player} />
        ) : (
          <span className="editor__summary">
            Waypoint {selectedWaypoint + 1}/{clip.waypoints.length}
            {duration > 0 && ` · ${time.toFixed(1)} s / ${duration.toFixed(1)} s`}
          </span>
        )}
      </div>

      <div className="editor__body">
        {/*
          Cofanie NAD zakładkami, nie w którejś z nich: jedna historia obsługuje
          ciało, tor i waypoint tak samo, więc schowane w „Ciele" byłoby
          nieosiągalne dokładnie wtedy, gdy cofasz przeciągnięcie waypointu.
          Całe przeciągnięcie uchwytu w scenie jest JEDNYM krokiem — inaczej
          trzeba by trzymać Ctrl+Z przez pół minuty, żeby wrócić przed gest.
        */}
        <div className="editor__history">
          <button
            type="button"
            className="btn btn--sm"
            onClick={onUndo}
            disabled={!canUndo}
            title="Cofnij ostatnią zmianę (Ctrl+Z)"
          >
            &larr; Cofnij
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ponów cofniętą zmianę (Ctrl+Shift+Z)"
          >
            Ponów &rarr;
          </button>
        </div>

        {sequenceBar ? (
          // Pusta Sekwencja nie ma kroku do ustawiania — co dalej, mówi player pod sceną.
          sequenceBar.step && sequenceBar.steps.length > 0 && <StepFields step={sequenceBar.step} />
        ) : (
          <>
            {flyerSwitch && <FlyerSwitch {...flyerSwitch} />}

            {/*
              Prawdziwe `<button>` w `role="tablist"`, nie `<div>` jak w makiecie:
              zakładka bez klawiatury i bez `aria-selected` byłaby niedostępna dla
              czytnika ekranu, a to jest GŁÓWNA nawigacja po edycji.
            */}
            <div className="editor__tabs" role="tablist" aria-label="Co edytujesz">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`editor-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`editor-panel-${id}`}
                  className={`editor__tab ${tab === id ? 'editor__tab--on' : ''}`}
                  onClick={() => onTabChange(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/*
              Dwa pudełka, nie jedno: zewnętrzne PRZEWIJA (kolumna ma wysokość okna), wewnętrzne
              rozciąga treść do jego pełnej wysokości — bez tego stopka zakładki „Pozycja ciała"
              nie miałaby dna, do którego się przykleić (`.editor__tabcontent--cialo`).
            */}
            <div
              role="tabpanel"
              id={`editor-panel-${tab}`}
              aria-labelledby={`editor-tab-${tab}`}
              className="editor__tabpanel"
            >
              <div className={`editor__tabcontent editor__tabcontent--${tab}`} onFocus={trackFocus} onBlur={dropFocus}>
                {/* Karty zapisu: na górze własnego kroku, w pozostałych schowane (patrz komentarz kolumny). */}
                <div className="card" hidden={tab !== 'cialo'}>
                  <SavePose
                    key={keys.pose}
                    pose={pose}
                    poses={poses}
                    kinds={kinds}
                    onSave={onPoseSave}
                    changed={changed}
                    tracksCount={tracksCount}
                    onShowTracks={onShowTracks}
                    hotkey={hot === 'pose'}
                  />
                </div>
                <div className="card" hidden={tab !== 'tor'}>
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
                <div className="card" hidden={tab !== 'szyk'}>
                  <FigureCard
                    key={draft.n}
                    formations={formations}
                    draft={draft}
                    canSave={canSaveFormation}
                    locked={locked}
                    loadedFormationId={loadedFormationId}
                    onSave={onFormationSave}
                    flyerTracks={flyerTracks}
                    colors={colors}
                    onGoTrack={onGoTrack}
                  />
                </div>
                {tab === 'cialo' && (
                  <PoseTuner
                    pose={pose}
                    changed={changed}
                    symmetric={symmetric}
                    onSymmetryToggle={onSymmetryToggle}
                    onAlignSides={onAlignSides}
                    onChange={onParamChange}
                    onReset={onResetPose}
                  >
                    <WindSection wind={wind} onWindChange={onWindChange} />
                  </PoseTuner>
                )}
                {tab === 'tor' && (
                  <TrackTab clip={clip} selectedWaypoint={selectedWaypoint} {...rest} />
                )}
                {tab === 'waypoint' && (
                  <WaypointTab clip={clip} selectedWaypoint={selectedWaypoint} {...rest} />
                )}
                {tab === 'szyk' && (
                  <SzykTab {...szykProps} leaderDelta={leaderDelta} onLeaderDeltaChange={setLeaderDelta} />
                )}
              </div>
            </div>
          </>
        )}

        {/* Otwarta Sekwencja zostaje zamontowana także poza widokiem Sekwencji (krok, zwykła edycja):
            wpisana nazwa przeżywa wejście w krok, a Ctrl+S dalej ją zapisze. */}
        {sequenceProps.editor.sequence && (
          <div hidden={!sequenceBar}>
            <SequenceEditor key={sequenceProps.editorKey} {...sequenceProps.editor} />
          </div>
        )}
      </div>
    </aside>
  );
}
