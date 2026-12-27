import { poseIdAt } from '../anim/clip.js';
import { SMOOTH_PARTS } from '../anim/section.js';
import { Row } from './PoseTuner.jsx';
import { plural } from './Relations.jsx';
import { span } from './waypointPick.js';

/** Suwak kursu waypointu — obrót wokół pionowej osi tunelu, pełny zakres. */
const HEADING_CONTROL = { path: 'heading', label: 'Obrót w tunelu (kurs)', min: -180, max: 180 };

const PART_LABELS = { place: 'Miejsce i tempo', turn: 'Obrót ciała', joints: 'Ręce i nogi' };

/**
 * Zaznaczenie: odcinek wybrany z list działa też bez klawiatury, a klawisze na osi są szybsze. Co dokładnie jest
 * zaznaczone, mówi player tuż nad paskiem — tu powtórzenie zabierałoby wysokość scenie.
 */
function Picked({ picked, selectedWaypoint, count, onPick, onRemove }) {
  const [from, to] = [picked[0], picked.at(-1)];
  const several = picked.length > 1;
  // Wybrany (ten z suwaków) zostaje, gdy mieści się w nowym odcinku.
  const pick = (a, b) => onPick(span(a, b), Math.min(b, Math.max(a, selectedWaypoint)));
  const numbers = (a, b) => span(a, b).map((i) => <option key={i} value={i}>{i + 1}</option>);
  return (
    <div className="pickrow">
      <div className="panel__row" role="group" aria-label="Zaznaczone waypointy">
        <label>
          od
          <select className="input input--sm" aria-label="Zaznacz od waypointu" value={from} onChange={(e) => pick(Number(e.target.value), to)}>
            {numbers(0, to)}
          </select>
        </label>
        <label>
          do
          <select className="input input--sm" aria-label="Zaznacz do waypointu" value={to} onChange={(e) => pick(from, Number(e.target.value))}>
            {numbers(from, count - 1)}
          </select>
        </label>
        {several ? (
          <button type="button" className="btn btn--sm" onClick={() => onPick([selectedWaypoint], selectedWaypoint)}>
            Tylko {selectedWaypoint + 1}
          </button>
        ) : (
          <button type="button" className="btn btn--sm" onClick={() => pick(0, count - 1)} disabled={count < 2} title="Zaznacz wszystkie waypointy">
            Cały tor
          </button>
        )}
        <button type="button" className="btn btn--sm" onClick={onRemove} disabled={picked.length === count}>
          Usuń{several ? ` ${picked.length} ${plural(picked.length, ['waypoint', 'waypointy', 'waypointów'])}` : ''}
        </button>
      </div>
      <p className="panel__note">Kilka naraz: na osi Shift+klik = odcinek, Ctrl+klik (⌘) = dołóż albo zdejmij jeden.</p>
    </div>
  );
}

/**
 * Wygładzanie zaznaczonych (`smoothWaypoints`). Suwak podaje czas, nie „siłę": wprost mówi, co zniknie, a co zostanie,
 * i znaczy to samo przy gęstym i rzadkim Torze.
 *
 * Wysokość zakładki nie zależy ani od suwaka, ani od tego, czy zaznaczony jest jeden waypoint, czy kilka: pasek rośnie
 * w górę kosztem sceny, więc dopisek, który się pojawia, przesuwałby suwak pod palcem i kropki pod kolejnym Ctrl+klik.
 */
function Smooth({ picked, clip, seconds, parts, onSmooth, onParts, onGestureStart, onGestureEnd }) {
  const last = clip.closed ? clip.waypoints.length : clip.waypoints.length - 1;
  const movable = picked.some((i) => i > 0 && i < last);
  const shown = !movable ? 'początek i koniec stoją' : seconds > 0 ? `${seconds.toFixed(1).replace('.', ',')} s` : '—';
  return (
    <div className="smoothrow">
      <label className="tuner__row">
        <span className="tuner__name">
          Wygładź: znikają ruchy krótsze niż <em>{shown}</em>
        </span>
        <input
          type="range"
          min="0"
          max="3"
          step="0.1"
          value={seconds}
          disabled={!movable || parts.length === 0}
          onChange={(e) => onSmooth(parseFloat(e.target.value))}
          onPointerDown={onGestureStart}
          onPointerUp={onGestureEnd}
          onPointerCancel={onGestureEnd}
        />
      </label>
      <div className="panel__row" role="group" aria-label="Co wygładzać">
        {SMOOTH_PARTS.map((part) => (
          <button
            key={part}
            type="button"
            className={`btn btn--sm ${parts.includes(part) ? 'btn--on' : ''}`}
            aria-pressed={parts.includes(part)}
            onClick={() => onParts(SMOOTH_PARTS.filter((p) => (p === part ? !parts.includes(p) : parts.includes(p))))}
          >
            {PART_LABELS[part]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Zakładka „Waypoint": wszystko, co dotyczy zaznaczonego punktu toru albo kilku naraz (`picked`) — przypisanie
 * sylwetki, położenie x/z/wysokość, kurs w tunelu, rozkład orientacji, wygładzanie, usuwanie. Suwaki pokazują
 * wartości wybranego (`selectedWaypoint`), a ruszają wszystkie zaznaczone o tyle samo.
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
  picked,
  onPick,
  onRemove,
  smoothSeconds,
  smoothParts,
  onSmooth,
  onSmoothParts,
  onGestureStart,
  onGestureEnd,
  onMove,
  currentPoseName,
  onWaypointPoseAssign,
  onWaypointPoseClear,
  onWaypointSpread,
  onWaypointSpreadForward,
  onWaypointSpreadPicked,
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
  const several = picked.length > 1;
  const poses = new Set(picked.map((i) => poseIdAt(clip, i)?.poseId ?? 'brak, z panelu'));
  const set = (axis, value) => onMove(selectedWaypoint, { ...waypoint.at, [axis]: value });

  const axes = [
    ['x', 'W bok', -waypointLimit.radius, waypointLimit.radius],
    ['z', 'Przód / tył', -waypointLimit.radius, waypointLimit.radius],
    ['y', 'Wysokość', waypointLimit.minY, waypointLimit.maxY],
  ];

  return (
    <>
      <Picked picked={picked} selectedWaypoint={selectedWaypoint} count={clip.waypoints.length} onPick={onPick} onRemove={onRemove} />

      <p className="panel__label panel__label--sub">
        {several ? (
          `Pozycja zaznaczonych: ${[...poses].join(', ')}`
        ) : (
          <>
            Pozycja waypointu {selectedWaypoint + 1}
            {waypoint.poseId
              ? `: ${waypoint.poseId}`
              : `${effective ? ` — jak poprzedni: ${effective.poseId}` : ' — brak, z panelu'}`}
          </>
        )}
      </p>
      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={onWaypointPoseAssign}>
          Przypisz &bdquo;{currentPoseName}&rdquo;
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onWaypointPoseClear}
          disabled={!picked.some((i) => clip.waypoints[i].poseId)}
        >
          Wyczyść
        </button>
      </div>
      {several ? (
        <div className="panel__row">
          <button
            type="button"
            className="btn btn--sm"
            onClick={onWaypointSpreadPicked}
            disabled={!effective}
            title={`Sylwetka z waypointu ${selectedWaypoint + 1} trafia na wszystkie zaznaczone; reszta toru zostaje`}
          >
            Wyrównaj zaznaczone do {selectedWaypoint + 1}
          </button>
        </div>
      ) : (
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
      )}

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
        {several ? 'Kurs zaznaczonych w tunelu' : `Kurs waypointu ${selectedWaypoint + 1} w tunelu${waypointHeadingOwn ? '' : ' — jak poprzedni'}`}
      </p>
      <div className="tuner">
        <Row
          pose={{ heading: waypointHeading }}
          control={HEADING_CONTROL}
          side={null}
          onChange={onWaypointHeadingChange}
        />
      </div>

      <Smooth
        picked={picked}
        clip={clip}
        seconds={smoothSeconds}
        parts={smoothParts}
        onSmooth={onSmooth}
        onParts={onSmoothParts}
        onGestureStart={onGestureStart}
        onGestureEnd={onGestureEnd}
      />

      <p className="panel__label panel__label--sub">Rozłóż orientację {several ? 'na zaznaczonych' : 'na torze'}</p>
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

      {several ? (
        <p className="panel__note">
          Suwaki pokazują waypoint {selectedWaypoint + 1}, a ruszają wszystkie zaznaczone o tyle samo, jak kropka w scenie (Góra,
          Przód, Bok) i klatka na osi. Kąt z „Pozycji ciała” trafia na wszystkie. Reszta toru stoi. Cienka linia w scenie to
          Tor sprzed wygładzenia. Wszystko cofa Ctrl+Z.
        </p>
      ) : (
      <p className="panel__note">
        Pozycja obowiązuje OD tego waypointu w przód, aż do następnej zmiany &mdash; klik w katalogu
        kładzie ją na zaznaczony waypoint i leci od niego dalej. &bdquo;Wyrównaj&rdquo; kasuje późniejsze
        zmiany pozycji. W widoku Góra przesuniesz kropkę w scenie po komorze, w widokach Przód i Bok
        w pionie. Wszystko cofa Ctrl+Z.
      </p>
      )}
    </>
  );
}
