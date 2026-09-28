import { useEffect, useRef, useState } from 'react';
import { read, write } from '../data/store.js';
import { clipDuration } from '../anim/clip.js';
import { TrackTimeline } from './TrackTimeline.jsx';
import { AnimationSection } from './AnimationSection.jsx';
import { PoseTuner, changesLabel } from './PoseTuner.jsx';
import { TrackTab } from './TrackTab.jsx';
import { WaypointTab } from './WaypointTab.jsx';
import { CameraStrip } from './CameraStrip.jsx';
import { WindSection } from './WindSection.jsx';
import { SequenceBar, SequenceSummary } from './SequenceBar.jsx';
import { SzykTab, FlyerSwitch } from './SzykTab.jsx';

/**
 * Tor lotu jako pasek na całą szerokość ekranu, POD panelem bocznym i sceną
 * (`.workarea`) — patrz docs/superpowers/specs/2026-09-16-panel-waypoint-design.md.
 *
 * Podział idzie wzdłuż pytania „co właśnie edytuję":
 *
 *   Pozycja ciała — strojenie stawów (`PoseTuner`, przeniesiony z panelu)
 *   Tor           — wzorce, wielkość, czas, pętla: rzeczy zmieniające CAŁĄ trasę
 *   Waypoint      — przypisanie pozy, x/z/wysokość, kurs: JEDEN punkt toru
 *   Szyk          — liczba flyerów, miejsce w szyku, opóźnienia, „Za liderem" (pasek-boczny, B1)
 *
 * Pasek jest miejscem aktywnej edycji Toru/Waypointu/Ciała/Szyku. Panel boczny
 * (pasek-boczny, Z3) trzyma do tego zapis i bibliotekę — karta „W edytorze" na
 * górze każdej zakładki, nie tylko listę zapisanych rekordów. Wcześniej strojenie
 * ciała siedziało w 300-pikselowym panelu, a tor i waypoint w dwóch zwijanych
 * foldach obok siebie: instruktor nie miał jednej odpowiedzi na „gdzie jestem".
 *
 * Player (nawigacja ◀ + − ▶, oś czasu, odtwarzanie) jest POZA zakładkami, na
 * samym dole i zawsze widoczny — przełączenie zakładki nie ma zabierać kontroli
 * nad czasem. Wiersz nawigacji działa też przy jednym waypoincie ("+" jest wtedy
 * jedynym aktywnym przyciskiem); oś czasu i odtwarzanie mają sens dopiero od
 * dwóch, więc chowają się przy `clipDuration(clip) <= 0`.
 *
 * Zakładka jest stanem `App.jsx`, nie tutejszym: chwyt uchwytu w scenie ma ją
 * przełączyć (waypoint → „Waypoint", kończyna → „Pozycja ciała"), a scena
 * o pasku nic nie wie. Minimalizacja zostaje lokalna — to czysto wizualna decyzja.
 */
/*
 * Wysokość rozwiniętego paska ustala użytkownik uchwytem na górnej krawędzi (residua v3,
 * 2026-09-28: stała `max(46vh, 576px)` zabierała ~60% okna). Zapis per przeglądarka; bez niego
 * domyślna z CSS. Podłoga jak w CSS: nagłówek, listwa Kamera, zakładki i player zajmują 219 px,
 * w ujęciu sędziowskim 259 (linia statusu) — plus ~60 px treści zakładki. Sufit: scena zostaje
 * z podłogą 240 px jak w `.app`.
 */
const HEIGHT_KEY = 'tunnel.trackbar.height';
const MIN_HEIGHT = 320;
const SCENE_FLOOR = 240;
const STEP = 24;
const fit = (h) => Math.round(Math.max(MIN_HEIGHT, Math.min(h, window.innerHeight - SCENE_FLOOR)));

const TABS = [
  ['cialo', 'Pozycja ciała'],
  ['tor', 'Tor'],
  ['waypoint', 'Waypoint'],
  ['szyk', 'Szyk'],
];

export function TrackBar({
  tab,
  onTabChange,
  // Listwa „Kamera" — zgrupowany obiekt (jak grupy `ControlPanel`), nie 11
  // kolejnych płaskich propsów do i tak długiej listy.
  cameraProps,
  // Widok Sekwencji (A2, P1): pola kroku + oś całości zamiast zakładek edytora.
  sequenceBar = null,
  // Zakładka „Szyk" i przełącznik flyera w nagłówku (pasek-boczny, B1–B2).
  szykProps,
  flyerSwitch = null,
  wind,
  onWindChange,
  clip,
  dt = 0,
  clockStart = 0,
  selectedWaypoint,
  player,
  tunedWaypointNumber,
  waypointCount,
  onSelect,
  onAdd,
  onRemove,
  // Zakładka „Pozycja ciała" — wprost do `PoseTuner`, który wisiał w panelu.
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
  /*
   * Pasek startuje ZWINIĘTY zawsze, na desktopie tak samo jak na telefonie (N1, final
   * fix-wave: „menu toru lotu ma być default zminimalizowane" — wcześniej tylko telefon
   * startował zwinięty, przy 420 px wysokości zostawiłby scenie pasek nieba; desktop startował
   * rozwinięty i zabierał ~60% wysokości od razu). Rozwija się tą samą strzałką co zawsze — to
   * nadal decyzja użytkownika za każdym ładowaniem. Stan jest lokalny, nie w `tunnel.panel.v3`
   * (`usePanelState`): to czysto wizualna decyzja, przeładowanie wraca do zwiniętego.
   */
  const [minimized, setMinimized] = useState(true);
  const [height, setHeight] = useState(() => {
    const saved = read(HEIGHT_KEY);
    return Number.isFinite(saved) ? saved : null;
  });
  useEffect(() => {
    if (height !== null) write(HEIGHT_KEY, height);
  }, [height]);
  const barRef = useRef(null);
  const drag = useRef(null);
  // Odstęp „Za liderem" (zakładka „Szyk") — ustawienie akcji, nie dana Figury (dane to
  // `dt` flyerów). Żyje tu, nie w `SzykTab`: `TrackBar` jest zawsze zamontowany, `SzykTab`
  // tylko przy `tab === 'szyk'`, więc lokalny stan resetowałby się przy każdym powrocie
  // do zakładki (fix round 1, kontroler).
  const [leaderDelta, setLeaderDelta] = useState(0.8);
  const duration = clipDuration(clip);
  const time = clip.waypoints[selectedWaypoint]?.t ?? 0;

  return (
    <div
      ref={barRef}
      className={`trackbar ${minimized ? 'trackbar--min' : ''} ${sequenceBar ? 'trackbar--seq' : ''}`}
      style={height === null ? undefined : { '--trackbar-h': `${height}px` }}
    >
      {!minimized && (
        <div
          className="trackbar__grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Wysokość paska toru lotu"
          aria-valuenow={height ?? undefined}
          aria-valuemin={MIN_HEIGHT}
          tabIndex={0}
          title="Przeciągnij, żeby zmienić wysokość (albo strzałki ↑/↓)"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { y: e.clientY, from: barRef.current.offsetHeight };
          }}
          onPointerMove={(e) => {
            if (drag.current) setHeight(fit(drag.current.from + drag.current.y - e.clientY));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={(e) => {
            const by = { ArrowUp: STEP, ArrowDown: -STEP }[e.key];
            if (!by) return;
            e.preventDefault();
            setHeight(fit(barRef.current.offsetHeight + by));
          }}
        />
      )}
      {/*
        Pierwsze dziecko `.trackbar`, przyklejone do jego górnej krawędzi
        (właściciel) i POZA `.trackbar__body`: minimalizacja chowa tylko
        `__body`, a kamera ma być osiągalna zawsze — to cały sens listwy.
      */}
      <CameraStrip {...cameraProps} />

      <div className="trackbar__head">
        <h2 className="trackbar__title">{sequenceBar ? 'Sekwencja' : 'Tor lotu'}</h2>
        {sequenceBar ? (
          <SequenceSummary baked={sequenceBar.baked} player={player} />
        ) : (
          <span className="trackbar__summary">
            Waypoint {tunedWaypointNumber}/{clip.waypoints.length}
            {duration > 0 && ` · ${time.toFixed(1)} s / ${duration.toFixed(1)} s`}
          </span>
        )}
        {!sequenceBar && flyerSwitch && <FlyerSwitch {...flyerSwitch} />}
        {/*
          Strzałka-uchwyt zamiast przycisku tekstowego "Minimalizuj"/"Rozwiń"
          — właściciel: przycisk tekstowy za duży/za mocno rzuca się w oczy
          na pasku, który ma być raczej tłem niż główną akcją.
        */}
        <button
          type="button"
          className="btn btn--icon trackbar__toggle"
          onClick={() => setMinimized((m) => !m)}
          title={minimized ? 'Rozwiń tor lotu' : 'Zwiń tor lotu'}
          aria-label={minimized ? 'Rozwiń tor lotu' : 'Zwiń tor lotu'}
        >
          {minimized ? '▲' : '▼'}
        </button>
      </div>

      {sequenceBar ? (
        <div className="trackbar__body">
          <SequenceBar {...sequenceBar} player={player} onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
        </div>
      ) : (
        <div className="trackbar__body">
          {/*
            Prawdziwe `<button>` w `role="tablist"`, nie `<div>` jak w makiecie:
            zakładka bez klawiatury i bez `aria-selected` byłaby niedostępna dla
            czytnika ekranu, a to jest teraz GŁÓWNA nawigacja po edycji.
          */}
          <div className="trackbar__tabrow">
            <div className="trackbar__tabs" role="tablist" aria-label="Co edytujesz">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`trackbar-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`trackbar-panel-${id}`}
                  className={`trackbar__tab ${tab === id ? 'trackbar__tab--on' : ''}`}
                  onClick={() => onTabChange(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/*
              Cofanie NAD zakładkami, nie w którejś z nich: jedna historia obsługuje
              ciało, tor i waypoint tak samo, więc schowane w „Ciele" byłoby
              nieosiągalne dokładnie wtedy, gdy cofasz przeciągnięcie waypointu.
              Całe przeciągnięcie uchwytu w scenie jest JEDNYM krokiem — inaczej
              trzeba by trzymać Ctrl+Z przez pół minuty, żeby wrócić przed gest.
            */}
            <div className="trackbar__history">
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

            {/* Pusty rozpieracz, żeby środkowa kolumna wypadła NA ŚRODKU paska. */}
            <span />
          </div>

          {/*
            Dwa pudełka, nie jedno: zewnętrzne PRZEWIJA (pasek ma z góry ustaloną
            wysokość, patrz `.trackbar` w tokens.css), wewnętrzne układa treść
            w kolumny. Gdyby kolumny siedziały na pudełku z `overflow-y`, przy
            ograniczonej wysokości multicol tworzyłby kolejne kolumny W BOK i
            znikały za prawą krawędzią, zamiast przewijać się w pionie.
          */}
          <div
            role="tabpanel"
            id={`trackbar-panel-${tab}`}
            aria-labelledby={`trackbar-tab-${tab}`}
            className="trackbar__tabpanel"
          >
            <div className={`trackbar__tabcontent trackbar__tabcontent--${tab}`}>
              {tab === 'cialo' && (
                <>
                  <PoseTuner
                    pose={pose}
                    changed={changed}
                    symmetric={symmetric}
                    onSymmetryToggle={onSymmetryToggle}
                    onAlignSides={onAlignSides}
                    onChange={onParamChange}
                    onReset={onResetPose}
                  />
                  <WindSection wind={wind} onWindChange={onWindChange} />
                </>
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

          {/*
            Player na samym dole, jak w edytorze wideo: jedna linia nawigacji
            (poprzedni, +, −, następny) tuż nad osią czasu, pod nią odtwarzanie
            i tempo. Poza zakładkami — patrz nagłówek pliku.
          */}
          <div className="trackbar__player">
            {/*
              Który waypoint układasz — NAD osią czasu, poza zakładkami: to jest
              prawda przez cały czas i dotyczy wszystkiego, co robisz, a nie
              samego strojenia ciała, gdzie ta linia siedziała wcześniej
              (właściciel). Razem z licznikiem zmian, bo to ta sama odpowiedź na
              „co właściwie ruszam".
            */}
            <p className="trackbar__now">
              Układasz waypoint {tunedWaypointNumber} z {waypointCount}
              {changed > 0 ? ` · ${changesLabel(changed)}` : ''}
            </p>

            <TrackTimeline
              clip={clip}
              dt={dt}
              selectedWaypoint={selectedWaypoint}
              onSelect={onSelect}
              player={player}
              onAdd={onAdd}
              onRemove={onRemove}
            />
            {/* „Od początku" = start zegara FIGURY, nie aktywnego flyera: przy P#2 z dt 0,8
                skok do 0,8 s puszczałby P#1 od połowy toru. */}
            {duration > 0 && <AnimationSection start={clockStart} player={player} />}
          </div>
          {duration <= 0 && (
            <p className="panel__note">
              Jeden waypoint — postać stoi w miejscu. Dodaj kolejny (+ powyżej),
              żeby zacząć planować tor (wzorce są w zakładce &bdquo;Tor&rdquo;).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
