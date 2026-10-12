/**
 * Co robi przeciągnięcie zaznaczonego waypointu w scenie — zależy od widoku kamery (właściciel,
 * 2026-10-12): z góry przesuwasz go po komorze, z przodu i z boku zmieniasz wysokość, w pozostałych
 * ujęciach (Swobodna, Sideline, Centreline) klik tylko zaznacza. Suwaki w kroku Waypoint działają
 * w każdym widoku. `'plane'` = po płaszczyźnie poziomej, `'vertical'` = tylko wysokość, `null` = nic.
 */
export const dragModeFor = (view) => (view === 'top' ? 'plane' : view === 'front' || view === 'side' ? 'vertical' : null);
