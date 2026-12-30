import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clipDuration } from '../anim/clip.js';
import { PoseTuner, changesLabel } from './PoseTuner.jsx';
import { WindSection } from './WindSection.jsx';
import { TrackTab } from './TrackTab.jsx';
import { WaypointTab } from './WaypointTab.jsx';
import { SavePose } from './SavePose.jsx';
import { TrackCard, TRACK_STATUS } from './TrackCard.jsx';
import { FigureCard } from './FigureCard.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SequenceSummary, StepFields } from './SequenceBar.jsx';
import { SzykTab, FlyerSwitch } from './SzykTab.jsx';
import { VideoTab } from './VideoTab.jsx';
import { hotPart, saveCard, saveTarget } from './usePanelState.js';
import { rangesLabel } from './waypointPick.js';

/**
 * Pasek edycji pod sceną, razem z playerem (układ 2026-10-13, wariant B: biblioteka | scena, pod nią
 * player, pod nim edycja). Od 2026-10-12 do 13.10 stał w kolumnie po prawej; właściciel wolał dół,
 * a w widoku widza (telefon, strona) paska edycji nie ma wcale — zostaje sam player. Tło: pasek
 * „Tor lotu" z września, tylko niższy i z suwakami w kolumnach (partia = rząd kolumn).
 *
 * Podział idzie wzdłuż pytania „co właśnie edytuję":
 *
 *   Pozycja ciała — karta Pozycji (nazwa, kategoria, zapis), strojenie stawów (`PoseTuner`); wiatr
 *                   wyszedł do nagłówka (`WindSection`, 14.10) — jest globalny, nie z Pozycji
 *   Tor           — karta Toru (nazwa, zapis, „→ Figura"), wzorce, wielkość, czas, pętla: rzeczy
 *                   zmieniające CAŁĄ trasę
 *   Waypoint      — zaznaczony waypoint albo kilka naraz: przypisanie pozy, x/z/wysokość, kurs, wygładzanie, usuwanie
 *   Szyk          — karta Figury (nazwa, kod, grupa, zapis), liczba flyerów, miejsce w szyku,
 *                   opóźnienia, „Za liderem"
 *   Wideo         — film lotu obok awatara i szkic z analizy (`VideoTab`); przyjęte kąty idą do
 *                   „Pozycji ciała", więc stoi przy nim karta Pozycji
 *
 * W widoku Sekwencji zamiast zakładek stoją pola zaznaczonego kroku i edytor Sekwencji (kroki,
 * ostrzeżenia, zapis). Biblioteka (`ControlPanel`) to samo przeglądanie; player (oś czasu,
 * odtwarzanie) i listwa widoku mają własne miejsca przy scenie (`PlayerBar`, `CameraStrip`) —
 * zwinięcie kolumny nie zabiera kontroli nad czasem ani kamerą.
 *
 * Karty zapisu są zamontowane zawsze, a poza własnym krokiem tylko schowane (`hidden`): wpisana
 * nazwa przeżywa zmianę kroku, a Ctrl+S dosięga karty także z innego kroku — tak jak wtedy, gdy
 * stały w bibliotece (Z4). Ctrl+S klika główny przycisk zapisu karty wskazanej przez `saveTarget`:
 * zakładka biblioteki i krok kolumny (J6). Nazwę i stan tego samego rekordu pokazuje górny rząd nad sceną
 * (sesja 9), a jego „Zapisz” otwiera okienko z kartami. Gdy zapis czeka tylko na nazwę, Ctrl+S przechodzi
 * do kroku karty i daje fokus w jej polu nazwy (`onNeedName`), zamiast nic nie robić. Bloku „Od czego
 * zacząć" nad zakładkami już nie ma (właściciel 2026-10-26): te same cztery wybory daje „Nowy" w bibliotece.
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
  ['wideo', 'Wideo'],
];

export function EditColumn({
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  // Wysokość paska ustawiona uchwytem na górnej krawędzi (px) albo `null` = z treści; `usePanelState`.
  height = null,
  onHeightChange,
  // Zakładka biblioteki (`tabOf`) — z krokiem kolumny wskazuje kartę, którą zapisze Ctrl+S.
  libraryTab,
  // `onNeedName(karta)` — przejście do kroku karty i fokus w jej polu nazwy, gdy zapis czeka tylko na nazwę.
  onNeedName,
  // Miejsce na nazwę, stan i „Zapisz” w górnym rzędzie nad sceną (`CameraStrip`).
  recordSlot,
  // Widok Sekwencji (A2, P1): pola kroku zamiast zakładek edytora.
  sequenceBar = null,
  // Karty zapisu: Pozycja (`poseProps`), Tor (`trackProps`), Figura (`formationProps`) i otwarta
  // Sekwencja (`sequenceProps`) — te same grupy, które z `App` dostaje biblioteka.
  poseProps: { poses, kinds, onPoseSave, tracksCount, onShowTracks },
  trackProps: { tracks, loadedTrackId, onTrackSave, onApprove, newOnly, hiddenPoses, flyerLabel, status, dirty: trackDirty, onToFigure },
  formationProps: { formations, draft, disciplines, locked, loadedFormationId, onFormationSave, flyerTracks, colors },
  sequenceProps,
  // Zakładka „Szyk" i przełącznik flyera nad zakładkami (pasek-boczny, B1–B2).
  szykProps,
  // Zakładka „Wideo": stan filmu i analizy (`useVideoAnalysis` w `App`) i przyjęcie kątów do suwaków.
  videoProps,
  flyerSwitch = null,
  wind,
  onWindChange,
  clip,
  selectedWaypoint,
  // Zaznaczone naraz (rosnąco, razem z wybranym) — zakładka „Waypoint" działa na wszystkie.
  picked,
  player,
  // Zakładka „Pozycja ciała" — wprost do `PoseTuner`.
  pose,
  changed,
  symmetric,
  // Rozwinięta partia suwaków (stan `App`: wybiera uchwyty w scenie).
  openGroup,
  onOpenGroupChange,
  onSymmetryToggle,
  onAlignSides,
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
  // Z4/J6: Ctrl+S (⌘S) = główny przycisk zapisu wskazanej karty, z jego strażnikami (wyłączony
  // przycisk nie reaguje na `click()`, nadpisanie dalej pyta). Działa też przy zwiniętej kolumnie
  // i z kroku, w którym karty nie widać — jest zamontowana. Gdy przycisk jest wyłączony tylko dlatego,
  // że brakuje nazwy, zapis przechodzi do jej pola (`onNeedName`). W widoku Sekwencji kart Pozycji, Toru
  // i Figury nie ma w drzewie (a biblioteka bywa wtedy na Figurach — „+ Dodaj Figurę"), więc celem jest
  // zawsze Sekwencja.
  // Zakładka Sekwencji w bibliotece bez otwartej Sekwencji nie ma czego zapisać — wtedy liczy się krok kolumny.
  const level = sequenceBar ? 'sequences' : libraryTab === 'sequences' && !sequenceProps.editor.sequence ? 'tracks' : libraryTab;
  const card = saveCard(level, tab);
  const save = useCallback(() => {
    const button = document.querySelector(saveTarget(level, tab));
    const field = document.querySelector(`#card-${card} [aria-label^="Nazwa"]`);
    if (button?.disabled && field && !field.disabled && !field.value.trim()) onNeedName(card);
    else button?.click();
  }, [level, tab, card, onNeedName]);
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      // `preventDefault` zawsze: bez tego przeglądarka otwiera „Zapisz stronę".
      e.preventDefault();
      // Trzymanie Ctrl+S powtarza `keydown` (e.repeat) — bez tej strażniczki
      // każde powtórzenie po rozstrzygnięciu zapisu klikało przycisk od nowa
      // (kolejne PUT-y, ponowne pytanie o nadpisanie).
      if (e.repeat) return;
      save();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [save]);
  // Rekord w górnym rzędzie: ten, który zapisze Ctrl+S. [poziom, nazwa, stan, czy są niezapisane zmiany]
  const figure = formations.find((f) => f.id === loadedFormationId);
  const figureDirty = flyerTracks.some((t) => t.dirty);
  const [recordLevel, recordName, recordState, unsaved] = {
    pose: ['Pozycja', pose.name ?? pose.id, changed ? changesLabel(changed) : 'bez zmian', changed > 0],
    track: ['Tor', tracks.find((t) => t.id === loadedTrackId)?.label ?? 'Nowy tor', TRACK_STATUS[status], trackDirty],
    figure: ['Figura', figure?.label ?? 'Nowa Figura', !figure ? 'niezapisana' : figureDirty ? 'zmiany' : 'z biblioteki', figureDirty],
    sequence: ['Sekwencja', sequenceProps.editor.record?.label ?? 'Nowa Sekwencja', !sequenceProps.editor.record ? 'niezapisana' : sequenceProps.editor.dirty ? 'zmiany' : 'z biblioteki', sequenceProps.editor.dirty],
  }[card];
  // Karta kroku stoi w okienku zawsze, także gdy Ctrl+S celuje w inną (biblioteka na Figurach, krok Sekwencji).
  const step = hotPart(tab);
  const shows = (part) => card === part || step === part;

  // Udany zapis zamyka okienko: stan w górnym rzędzie mówi resztę. Błąd i „Anuluj” zostawiają je z wpisaną nazwą.
  const saveMenu = useRef(null);
  const closing = (fn) => async (...args) => {
    const out = await fn(...args);
    if (out !== false) saveMenu.current?.hidePopover();
    return out;
  };

  /*
   * Uchwyt wysokości (właściciel 2026-10-26): domyślnie pasek jest tak wysoki, jak jego treść (wszystkie suwaki
   * otwartej partii bez przewijania, dopóki scenie zostaje ok. 180 px — CSS), a uchwyt na górnej krawędzi podnosi
   * go albo obniża, względem punktu chwytu (pasek nie skacze na starcie gestu); dwuklik wraca do wysokości z treści.
   * Klawiatura: strzałki po 24 px. Natywne `resize: vertical` odpada — jego chwyt jest w prawym dolnym rogu,
   * czyli na krawędzi okna.
   */
  const grip = useRef(null); // [y chwytu, wysokość paska w chwili chwytu] na czas gestu
  const setHeight = (h) => onHeightChange(Math.max(120, Math.min(Math.round(window.innerHeight * 0.85), Math.round(h))));
  const gripDown = (e) => {
    if (e.button !== 0) return;
    grip.current = [e.clientY, e.currentTarget.parentElement.offsetHeight];
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const gripMove = (e) => grip.current && setHeight(grip.current[1] + grip.current[0] - e.clientY);
  const gripUp = () => (grip.current = null);
  const gripKey = (e) => {
    const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    setHeight(e.currentTarget.parentElement.offsetHeight + dir * 24);
  };

  return (
    <aside
      id="editor"
      className={`editor ${collapsed ? 'editor--collapsed' : ''} ${height ? 'editor--sized' : ''}`}
      aria-label="Edycja"
      style={height ? { '--editor-h': `${height}px` } : undefined}
    >
      {!collapsed && (
        <div
          className="editor__grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Wysokość paska edycji"
          title="Przeciągnij, żeby zmienić wysokość; dwuklik = wysokość z treści"
          tabIndex={0}
          onPointerDown={gripDown}
          onPointerMove={gripMove}
          onPointerUp={gripUp}
          onPointerCancel={gripUp}
          onLostPointerCapture={gripUp}
          onDoubleClick={() => onHeightChange(null)}
          onKeyDown={gripKey}
        />
      )}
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
          {collapsed ? '▴' : '▾'}
        </button>
        <h2 className="editor__title">{sequenceBar ? 'Sekwencja' : 'Edycja'}</h2>
        {sequenceBar ? (
          <SequenceSummary baked={sequenceBar.baked} player={player} />
        ) : (
          <span className="editor__summary">
            {picked.length > 1 ? `Waypointy ${rangesLabel(picked)}, wybrany ${selectedWaypoint + 1}` : `Waypoint ${selectedWaypoint + 1}/${clip.waypoints.length}`}
            {duration > 0 && ` · ${time.toFixed(1)} s / ${duration.toFixed(1)} s`}
          </span>
        )}
        {/* Który flyer układasz — w nagłówku, żeby rząd zakładek zostawał niski. */}
        {!sequenceBar && flyerSwitch && <FlyerSwitch {...flyerSwitch} />}
        <WindSection wind={wind} onWindChange={onWindChange} />
        {/*
          Cofanie w nagłówku, nie w którejś z zakładek: jedna historia obsługuje ciało, tor i waypoint
          tak samo, więc schowane w „Ciele" byłoby nieosiągalne dokładnie wtedy, gdy cofasz przeciągnięcie
          waypointu. Całe przeciągnięcie uchwytu w scenie jest JEDNYM krokiem. Przy zwiniętym pasku
          zostaje na widoku.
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
      </div>

      {recordSlot &&
        createPortal(
          <>
            <span className="card__lvl">{recordLevel}</span>
            <strong className="recordbar__name" title={recordName}>{recordName}</strong>
            <span className={`pill ${unsaved || /^niezapisan/.test(recordState) ? 'pill--dirty' : ''}`}>{recordState}</span>
            {/* W widoku Sekwencji kart Pozycji, Toru i Figury nie ma — jej pola stoją w pasku, więc zapis idzie wprost. */}
            <button
              type="button"
              className={`btn btn--sm ${unsaved ? 'btn--primary' : ''}`}
              title={unsaved ? 'Niezapisane zmiany — Ctrl+S' : 'Ctrl+S'}
              {...(sequenceBar ? { onClick: save } : { popovertarget: 'savemenu' })}
            >
              Zapisz
            </button>
          </>,
          recordSlot
        )}
      {!sequenceBar && (
        <div className="savemenu" id="savemenu" ref={saveMenu} popover="auto" role="dialog" aria-label="Zapis">
          {card === 'sequence' && (
            <button type="button" className="btn btn--sm btn--wide btn--primary" onClick={() => onNeedName('sequence')}>
              Przejdź do zapisu Sekwencji
            </button>
          )}
          <div hidden={!shows('pose')}>
            <SavePose
              key={keys.pose}
              pose={pose}
              poses={poses}
              kinds={kinds}
              onSave={closing(onPoseSave)}
              changed={changed}
              tracksCount={tracksCount}
              onShowTracks={closing(onShowTracks)}
              hotkey={card === 'pose'}
            />
          </div>
          <div hidden={!shows('track')}>
            <TrackCard
              key={keys.track}
              tracks={tracks}
              loadedTrackId={loadedTrackId}
              hiddenPoses={hiddenPoses}
              onSave={closing(onTrackSave)}
              newOnly={newOnly}
              status={status}
              onToFigure={closing(onToFigure)}
              onApprove={onApprove}
              hotkey={card === 'track'}
            />
          </div>
          <div hidden={!shows('figure')}>
            <FigureCard
              key={draft.n}
              formations={formations}
              draft={draft}
              disciplines={disciplines}
              locked={locked}
              loadedFormationId={loadedFormationId}
              onSave={closing(onFormationSave)}
              flyerTracks={flyerTracks}
              colors={colors}
            />
          </div>
        </div>
      )}

      <div className={`editor__body ${sequenceBar ? 'editor__body--seq' : ''}`}>
        {sequenceBar ? (
          // Pusta Sekwencja nie ma kroku do ustawiania — co dalej, mówi player pod sceną.
          sequenceBar.step && sequenceBar.steps.length > 0 && <StepFields step={sequenceBar.step} />
        ) : (
          <>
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
              Dwa pudełka, nie jedno: zewnętrzne PRZEWIJA (pasek ma stałą wysokość, czego nie zmieści,
              przewija się w nim), wewnętrzne układa treść zakładki w kolumny (`.editor__tabcontent`).
            */}
            <div
              role="tabpanel"
              id={`editor-panel-${tab}`}
              aria-labelledby={`editor-tab-${tab}`}
              className="editor__tabpanel"
            >
              <div className={`editor__tabcontent editor__tabcontent--${tab}`}>
                {tab === 'cialo' && (
                  <PoseTuner
                    pose={pose}
                    changed={changed}
                    symmetric={symmetric}
                    openGroup={openGroup}
                    onOpenGroupChange={onOpenGroupChange}
                    onSymmetryToggle={onSymmetryToggle}
                    onAlignSides={onAlignSides}
                    onReset={onResetPose}
                  />
                )}
                {tab === 'tor' && (
                  <TrackTab clip={clip} selectedWaypoint={selectedWaypoint} {...rest} />
                )}
                {tab === 'waypoint' && (
                  <WaypointTab clip={clip} selectedWaypoint={selectedWaypoint} picked={picked} {...rest} />
                )}
                {tab === 'szyk' && (
                  <SzykTab {...szykProps} leaderDelta={leaderDelta} onLeaderDeltaChange={setLeaderDelta} />
                )}
                {/* Klucz = wczytana analiza: ręczne (od)znaczenia nie przechodzą na inny plik. */}
                {tab === 'wideo' && <VideoTab key={videoProps.video.analysis?.n ?? 0} pose={pose} {...videoProps} />}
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
