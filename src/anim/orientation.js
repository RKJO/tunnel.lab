/**
 * Kurs flyera w tunelu — jedyny obrót, który należy do TORU.
 *
 * Dwa poziomy, rozdzielone celowo:
 *
 *  - ułożenie ciała (belly, back, sit, head-down) i stawy siedzą w POZYCJI;
 *  - kurs — w którą stronę flyer patrzy, obrót wokół pionowej osi tunelu —
 *    siedzi w WAYPOINCIE TORU, bo tylko on zależy od toru: carving obraca go po
 *    okręgu, turn w miejscu, Eagle i linie go nie ruszają.
 *
 * Wcześniej ten sam sztywny obrót całej sylwetki był w trzech miejscach naraz
 * (kąty na waypoincie, miednica, `body` pozycji) i ten sam wygląd miał nieskończenie
 * wiele zapisów. Teraz kurs jest jedną liczbą na waypoincie, a ułożenie — pozycją.
 */

const DEG = 180 / Math.PI;

/** Kąt sprowadzony do zakresu [-180, 180). */
export const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Kurs obowiązujący na waypoincie — własny albo odziedziczony z wcześniejszej.
 *
 * Ta sama reguła co przy `poseId`: wartość znaczy „OD tego waypointu w przód", więc
 * w danych zostają wyłącznie punkty zmiany. Przed pierwszym obowiązuje zero —
 * dokładnie to, co rysował stary tryb `fixed` dla waypointu bez kursu.
 */
export function headingAt(clip, index) {
  for (let i = Math.min(index, clip.waypoints.length - 1); i >= 0; i -= 1) {
    if (Number.isFinite(clip.waypoints[i].heading)) return clip.waypoints[i].heading;
  }
  return 0;
}

/** Wspólny szkielet rozkładów: przepisuje kurs na waypointach zakresu, resztę zostawia. */
function withHeading(clip, from, to, compute) {
  return {
    ...clip,
    waypoints: clip.waypoints.map((waypoint, i) => {
      if (i < from || i > to) return waypoint;
      const h = compute(waypoint, i);
      return h === null ? waypoint : { ...waypoint, heading: wrap(h) };
    }),
  };
}

/**
 * Wpisuje kurs „głową do osi tunelu" (albo od niej, gdy `away`).
 *
 * Kąt liczy się z POŁOŻENIA waypointu, raz, i zostaje liczbą. Przesunięcie waypointu
 * później go nie przelicza — chcesz z powrotem do środka, klikasz jeszcze raz.
 *
 * `frontOf(clip, i)` to przód pozycji waypointu w stopniach (`frontAngle`). Back ma
 * przód odwrócony o pół obrotu względem belly, więc ten sam cel wymaga innego
 * kursu. Przód dostarcza wołający: ten plik nie zna rigu ani three.js.
 *
 * Konwencja kąta jak w `frontAngle` (`src/anim/facing.js`): `atan2(x, z)`,
 * zero patrzy w +Z.
 */
export function aimAtAxis(
  clip,
  { from = 0, to = clip.waypoints.length - 1, away = false, frontOf = () => 0 } = {}
) {
  return withHeading(clip, from, to, (waypoint, i) => {
    const { x, z } = waypoint.at;
    // Waypoint dokładnie na osi nie ma dokąd celować — zostawiamy, co było.
    if (Math.hypot(x, z) < 1e-6) return null;
    return Math.atan2(-x, -z) * DEG + (away ? 180 : 0) - frontOf(clip, i);
  });
}

/**
 * To samo dla „wzdłuż toru": cel to kierunek do NASTĘPNEGO waypointu. Cięciwa, nie
 * pochodna krzywej — pochodna w punkcie zwrotnym zanika, cięciwa jest zawsze.
 */
export function alongPath(clip, { from = 0, to = clip.waypoints.length - 1, frontOf = () => 0 } = {}) {
  return withHeading(clip, from, to, (waypoint, i) => {
    const next = clip.waypoints[i + 1] ?? (clip.closed ? clip.waypoints[0] : null);
    if (!next) return null;
    const dx = next.at.x - waypoint.at.x;
    const dz = next.at.z - waypoint.at.z;
    if (Math.hypot(dx, dz) < 1e-6) return null;
    return Math.atan2(dx, dz) * DEG - frontOf(clip, i);
  });
}
