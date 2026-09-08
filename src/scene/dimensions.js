/**
 * Wymiary komory lotu — jedyne źródło prawdy. Wszystko w metrach, skala 1:1.
 *
 * Odniesienie: FlySpot Warszawa — komora 4,2 m średnicy x 12 m wysokości.
 * 14 stóp (4,26 m) to światowy standard zawodniczy, więc FlySpot jest na standardzie.
 *
 * Układ współrzędnych: y = 0 to siatka (podłoga lotu), y rośnie w górę.
 * Drzwi są po stronie +X.
 */

export const CHAMBER = {
  radius: 2.1, // 4,2 m średnicy
  height: 12,
  /** Pierścienie łączące segmenty szyby. */
  ringHeights: [0, 4, 8, 12],
  ringRadius: 2.16,
  ringThickness: 0.05,
  /** Pionowe słupki między panelami szyby. */
  mullionCount: 12,
  mullionRadius: 0.035,
};

export const DOOR = {
  width: 0.9,
  height: 2.0,
  /** Kąt na obwodzie: 0 = strona +X. */
  angle: 0,
  frameThickness: 0.06,
};

/**
 * Wysokość, na której leci flyer w pozycji belly. Realnie kilka metrów nad
 * siatką; 1,5 m to wygodny punkt do kadrowania i typowa wysokość na kursie.
 */
export const FLIGHT_ALTITUDE = 1.5;

/** Wzrost postaci — potrzebny, żeby proporcja człowiek:komora się zgadzała. */
export const FLYER_HEIGHT = 1.8;
