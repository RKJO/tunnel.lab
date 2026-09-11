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
