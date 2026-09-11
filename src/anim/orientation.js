/**
 * Kurs flyera w tunelu — jedyny obrót, który należy do TORU.
 *
 * Dwa poziomy, rozdzielone celowo:
 *
 *  - ułożenie ciała (belly, back, sit, head-down) i stawy siedzą w POZYCJI;
 *  - kurs — w którą stronę flyer patrzy, obrót wokół pionowej osi tunelu —
 *    siedzi w KLATCE TORU, bo tylko on zależy od toru: carving obraca go po
 *    okręgu, turn w miejscu, Eagle i linie go nie ruszają.
 *
 * Wcześniej ten sam sztywny obrót całej sylwetki był w trzech miejscach naraz
 * (kąty na klatce, miednica, `body` pozycji) i ten sam wygląd miał nieskończenie
 * wiele zapisów. Teraz kurs jest jedną liczbą na klatce, a ułożenie — pozycją.
 */

const DEG = 180 / Math.PI;

/** Kąt sprowadzony do zakresu [-180, 180). */
export const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Kurs obowiązujący na klatce — własny albo odziedziczony z wcześniejszej.
 *
 * Ta sama reguła co przy `poseId`: wartość znaczy „OD tej klatki w przód", więc
 * w danych zostają wyłącznie punkty zmiany. Przed pierwszym obowiązuje zero —
 * dokładnie to, co rysował stary tryb `fixed` dla klatki bez kursu.
 */
export function headingAt(clip, index) {
  for (let i = Math.min(index, clip.keys.length - 1); i >= 0; i -= 1) {
    if (Number.isFinite(clip.keys[i].heading)) return clip.keys[i].heading;
  }
  return 0;
}

/** Wspólny szkielet rozkładów: przepisuje kurs na klatkach zakresu, resztę zostawia. */
function withHeading(clip, from, to, compute) {
  return {
    ...clip,
    keys: clip.keys.map((key, i) => {
      if (i < from || i > to) return key;
      const h = compute(key, i);
      return h === null ? key : { ...key, heading: wrap(h) };
    }),
  };
}

/**
 * Wpisuje kurs „głową do osi tunelu" (albo od niej, gdy `away`).
 *
 * Kąt liczy się z POŁOŻENIA klatki, raz, i zostaje liczbą. Przesunięcie klatki
 * później go nie przelicza — chcesz z powrotem do środka, klikasz jeszcze raz.
 *
 * `frontOf(clip, i)` to przód pozycji klatki w stopniach (`frontAngle`). Back ma
 * przód odwrócony o pół obrotu względem belly, więc ten sam cel wymaga innego
 * kursu. Przód dostarcza wołający: ten plik nie zna rigu ani three.js.
 *
 * Konwencja kąta jak w `frontAngle` (`src/anim/facing.js`): `atan2(x, z)`,
 * zero patrzy w +Z.
 */
export function aimAtAxis(
  clip,
  { from = 0, to = clip.keys.length - 1, away = false, frontOf = () => 0 } = {}
) {
  return withHeading(clip, from, to, (key, i) => {
    const { x, z } = key.at;
    // Klatka dokładnie na osi nie ma dokąd celować — zostawiamy, co było.
    if (Math.hypot(x, z) < 1e-6) return null;
    return Math.atan2(-x, -z) * DEG + (away ? 180 : 0) - frontOf(clip, i);
  });
}

/**
 * To samo dla „wzdłuż toru": cel to kierunek do NASTĘPNEJ klatki. Cięciwa, nie
 * pochodna krzywej — pochodna w punkcie zwrotnym zanika, cięciwa jest zawsze.
 */
export function alongPath(clip, { from = 0, to = clip.keys.length - 1, frontOf = () => 0 } = {}) {
  return withHeading(clip, from, to, (key, i) => {
    const next = clip.keys[i + 1] ?? (clip.closed ? clip.keys[0] : null);
    if (!next) return null;
    const dx = next.at.x - key.at.x;
    const dz = next.at.z - key.at.z;
    if (Math.hypot(dx, dz) < 1e-6) return null;
    return Math.atan2(dx, dz) * DEG - frontOf(clip, i);
  });
}
