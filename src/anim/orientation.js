/**
 * Orientacja ciała względem TUNELU.
 *
 * Dwa poziomy obracania ciałem, rozdzielone celowo:
 *
 *  - stawy (w tym miednica) obracają się względem SAMEGO CIAŁA i siedzą w pozycji;
 *  - orientacja siedzi w KLATCE TORU i jest liczona względem tunelu — oś Y to oś
 *    przepływu, `y = 0` to siatka, poziomym odniesieniem jest linia środkowa komory.
 *
 * Pion jest zawsze pionem: obrócenie flyera w tunelu nie zmienia ani jednego kąta
 * w stawach, a podkręcenie miednicy nie zmienia tego, w którą stronę flyer leci.
 *
 * Do tej pory orientacja była LICZONA przy renderowaniu z reguł `facing`, przez co
 * nie dało się jej zobaczyć w suwakach, poprawić na jednej klatce ani cofnąć.
 * Tutaj jest daną.
 */

/**
 * Orientacja obowiązująca na klatce — własna, scalona z odziedziczoną.
 *
 * Wartość znaczy „OD tej klatki w przód", więc w danych zostają wyłącznie punkty
 * zmiany. Ta sama reguła co przy `poseId` w `clip.js`.
 *
 * Scalanie idzie OŚ PO OSI, bo punkt zmiany bywa częściowy: carving rusza samym
 * `yaw`, orbita pionowa samym `pitch`. Klatka podająca sam obrót nie ma prawa
 * przy okazji wyzerować pochylenia, które obowiązuje od wcześniejszej klatki.
 * Bliższa klatka wygrywa.
 *
 * Zwraca to, co niesie TOR — także niekompletne. Uzupełnienie brakujących osi
 * pozycją należy do wołającego: tu zerami wypełnić się nie da, bo zero to
 * konkretny obrót, a nie „nie wiem".
 */
export function bodyAt(clip, index) {
  let merged = null;
  for (let i = Math.min(index, clip.keys.length - 1); i >= 0; i -= 1) {
    const { body } = clip.keys[i];
    // Dalsza klatka wchodzi POD to, co już zebrane — bliższa ma wygrywać.
    if (body) merged = { ...body, ...merged };
  }
  return merged;
}

const DEG = 180 / Math.PI;

/** Kąt sprowadzony do zakresu (-180, 180]. */
export const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Wspólny szkielet obu rozkładów: przepisuje klatki w zakresie, resztę zostawia.
 *
 * Podstawą jest orientacja OBOWIĄZUJĄCA na klatce, nie jej własna — klatka
 * dziedzicząca też ma dostać sensowny `pitch` i `roll`, a nie zera. Źródłowy tor
 * zostaje nietknięty, bo cofanie w edytorze działa na wymianie obiektu.
 */
function withBody(clip, from, to, compute) {
  return {
    ...clip,
    keys: clip.keys.map((key, i) => {
      if (i < from || i > to) return key;
      const base = bodyAt(clip, i) ?? { pitch: 0, yaw: 0, roll: 0 };
      return { ...key, body: compute(key, base, i) };
    }),
  };
}

/**
 * Wpisuje w klatki orientację „głową do osi tunelu" (albo od niej, gdy `away`).
 *
 * Kąt liczy się z POŁOŻENIA klatki, raz, i zostaje liczbą. Przesunięcie klatki
 * później go NIE przelicza — wpisana orientacja jest twardą daną, jak położenie.
 * Chcesz z powrotem do środka: klikasz jeszcze raz.
 *
 * `pitch` i `roll` zostają nietknięte: ta operacja rozstrzyga wyłącznie to,
 * w którą stronę flyer jest zwrócony.
 *
 * Konwencja kąta jest ta sama co w `frontAngle` (`src/anim/facing.js`):
 * `atan2(x, z)`, czyli zero patrzy w +Z. Inna dawałaby ciche przekręcenie
 * o 90 stopni wszędzie tam, gdzie te dwie liczby się spotykają.
 */
export function aimAtAxis(clip, { from = 0, to = clip.keys.length - 1, away = false } = {}) {
  return withBody(clip, from, to, (key, base) => {
    const { x, z } = key.at;
    // Klatka dokładnie na osi nie ma dokąd celować — zostawiamy, co było.
    if (Math.hypot(x, z) < 1e-6) return base;
    const inward = Math.atan2(-x, -z) * DEG;
    return { ...base, yaw: wrap(away ? inward + 180 : inward) };
  });
}

/**
 * To samo dla „wzdłuż toru": kąt bierze się z kierunku lotu do następnej klatki,
 * a nie z położenia względem osi.
 *
 * Bierzemy cięciwę do NASTĘPNEJ klatki, nie pochodną krzywej: pochodna w punkcie
 * zwrotnym toru pionowego zanika, a cięciwa między klatkami jest określona zawsze.
 */
export function alongPath(clip, { from = 0, to = clip.keys.length - 1 } = {}) {
  return withBody(clip, from, to, (key, base, i) => {
    const next = clip.keys[i + 1] ?? (clip.closed ? clip.keys[0] : null);
    if (!next) return base;
    const dx = next.at.x - key.at.x;
    const dz = next.at.z - key.at.z;
    if (Math.hypot(dx, dz) < 1e-6) return base;
    return { ...base, yaw: wrap(Math.atan2(dx, dz) * DEG) };
  });
}
