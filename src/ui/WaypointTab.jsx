import { poseIdAt } from '../anim/clip.js';
import { Row } from './PoseTuner.jsx';

/** Suwak kursu waypointu — obrót wokół pionowej osi tunelu, pełny zakres. */
const HEADING_CONTROL = { path: 'heading', label: 'Obrót w tunelu (kurs)', min: -180, max: 180 };

/**
 * Zakładka „Waypoint": wszystko, co dotyczy JEDNEGO punktu toru — przypisanie
 * sylwetki, położenie x/z/wysokość, kurs w tunelu, rozkład orientacji.
 *
 * Treść przeniesiona dosłownie z dawnego prawego `<details>` w
 * `FlightPathSection.jsx`. Suwaki są od powtarzalności — uchwyt w scenie jest
 * szybszy, ale nie postawi waypointu dokładnie na 1,00 m od osi. Zakresy biorą
 * się z `waypointLimit` (granicy sylwetki TEGO waypointu), więc suwakiem nie da
 * się wyjechać poza to, co dopuszcza zacisk — i widać, że przy head-down wolno
 * podlecieć bliżej szyby niż przy back-fly.
 */
export function WaypointTab({
  clip,
  selectedWaypoint,
  onMove,
  currentPoseName,
  onWaypointPoseAssign,
  onWaypointPoseClear,
  onWaypointSpread,
  onWaypointSpreadForward,
  waypointHeading,
  waypointHeadingOwn,
  onWaypointHeadingChange,
  onOrientationSpread,
  waypointLimit,
}) {
  const waypoint = clip.waypoints[selectedWaypoint] ?? clip.waypoints[0];
  // Pozycja OBOWIĄZUJĄCA na waypoincie: własna albo odziedziczona z wcześniejszego.
  // Przyciski i etykiety mówią o niej, nie o tym, co akurat wpisano w ten jeden waypoint.
  const effective = poseIdAt(clip, selectedWaypoint);
  const set = (axis, value) => onMove(selectedWaypoint, { ...waypoint.at, [axis]: value });

  const axes = [
    ['x', 'W bok', -waypointLimit.radius, waypointLimit.radius],
    ['z', 'Przód / tył', -waypointLimit.radius, waypointLimit.radius],
    ['y', 'Wysokość', waypointLimit.minY, waypointLimit.maxY],
  ];

  return (
    <>
      <p className="panel__label panel__label--sub">
        Pozycja waypointu {selectedWaypoint + 1}
        {waypoint.poseId
          ? `: ${waypoint.poseId}`
          : `${effective ? ` — jak poprzedni: ${effective.poseId}` : ' — brak, z panelu'}`}
      </p>
      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={onWaypointPoseAssign}>
          Przypisz &bdquo;{currentPoseName}&rdquo;
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onWaypointPoseClear}
          disabled={!waypoint.poseId}
        >
          Wyczyść
        </button>
      </div>
      <div className="panel__row">
        <button
          type="button"
          className="btn btn--sm"
          onClick={onWaypointSpread}
          disabled={clip.waypoints.length < 2 || !effective}
          title="Sylwetka z tego waypointu trafia na WSZYSTKIE waypointy toru, kasując późniejsze zmiany pozycji"
        >
          Wyrównaj cały tor
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onWaypointSpreadForward}
          disabled={selectedWaypoint >= clip.waypoints.length - 1 || !effective}
          title="Sylwetka z tego waypointu trafia na resztę toru, kasując późniejsze zmiany pozycji"
        >
          Wyrównaj resztę
        </button>
      </div>

      {/*
        Wspólne opakowanie, bo `.trackbar__tabpanel--waypoint` układa zakładkę
        w kolumny CSS: bez niego trzy osie jednego położenia potrafiły się
        rozjechać na granicy kolumn.
      */}
      <div className="tuner">
      {axes.map(([axis, label, min, max]) => (
        <label key={axis} className="tuner__row">
          <span className="tuner__name">
            {label} <em>{waypoint.at[axis].toFixed(2)} m</em>
          </span>
          <input
            type="range"
            min={min}
            max={max}
            step="0.01"
            value={waypoint.at[axis]}
            onChange={(e) => set(axis, parseFloat(e.target.value))}
          />
        </label>
      ))}
      </div>

      {/*
        Kurs — w którą stronę flyer patrzy w tunelu — należy do waypointu toru,
        więc siedzi tu, obok jego położenia. Ułożenie ciała (belly, back…) jest
        w zakładce „Pozycja ciała".
      */}
      <p className="panel__label panel__label--sub">
        Kurs waypointu {selectedWaypoint + 1} w tunelu
        {waypointHeadingOwn ? '' : ' — jak poprzedni'}
      </p>
      <div className="tuner">
        <Row
          pose={{ heading: waypointHeading }}
          control={HEADING_CONTROL}
          side={null}
          onChange={onWaypointHeadingChange}
        />
      </div>

      <p className="panel__label panel__label--sub">Rozłóż orientację na torze</p>
      <div className="panel__row">
        {[
          ['inface', 'Głową do osi'],
          ['outface', 'Głową do ściany'],
          ['tangent', 'Wzdłuż toru'],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className="btn btn--sm"
            onClick={() => onOrientationSpread(mode)}
            title="Wpisuje kąty w waypointy — raz. Przesunięcie waypointu ich nie przeliczy."
          >
            {label}
          </button>
        ))}
      </div>

      <p className="panel__note">
        Pozycja obowiązuje OD tego waypointu w przód, aż do następnej zmiany &mdash;
        kliknij pozycję w katalogu w panelu bocznym, a wejdzie na zaznaczony waypoint
        i poleci od niego dalej. Waypoint 1 belly, waypoint 2 back: postać obróci się
        między nimi wzdłuż osi ciała, zamiast przeskoczyć. Żeby w środku toru wrócić
        do fazy neutralnej, przypisz neutralną jawnie. &bdquo;Wyrównaj&rdquo; działa
        inaczej niż przypisanie: kasuje późniejsze zmiany pozycji. Złap żółtą kropkę
        w scenie, żeby przesunąć waypoint po poziomie, kulkę nad nim — żeby zmienić
        wysokość. Wszystko cofa Ctrl+Z.
      </p>
    </>
  );
}
