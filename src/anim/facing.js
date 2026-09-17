import * as THREE from 'three';
import { buildRig, gazeDirection } from '../scene/rig.js';

/**
 * Czym flyer jest zwrócony w komorze — inface, outface, stycznie do toru.
 *
 * ## `heading` to nie to samo co `body.yaw`
 *
 * Zmierzone: przy belly zmiana `body.yaw` z 0 na 90 stopni NIE obraca głowy —
 * oś ciała trzyma się +Z, a rusza się ręka, z boku do góry. To jest obrót wokół
 * własnej osi podłużnej, czyli beczka. Bierze się to z kolejności składania
 * obrotów w scenie (`Rx(pitch)·Ry(yaw)·Rz(roll)`): yaw działa PRZED położeniem
 * ciała, w układzie postaci stojącej. Przy pozycjach pionowych oś ciała jest
 * pionowa, więc obrót wokół niej i kierunek w komorze to jedno i to samo —
 * i dlatego przy head-down `body.yaw` działa jak In Face / Out Face.
 *
 * `heading` jest osobną rzeczą: obrotem wokół PIONOWEJ OSI TUNELU, nakładanym
 * na zewnątrz orientacji pozy. Należy do toru lotu, nie do pozycji — pozycja
 * mówi „belly", tor mówi „głową do środka komory".
 *
 * ## Dlaczego to jest tryb, a nie kąt zapisany w waypoincie
 *
 * Gdyby generator zasiał kąt przy wstawianiu wzorca, zestarzałby się przy
 * pierwszej edycji: przesuwasz waypoint albo zmieniasz pozycję i figura po cichu
 * przestaje być inface, bo kąt pamięta stan sprzed zmiany. Zapisujemy DECYZJĘ
 * („ma patrzeć do środka"), a kąt liczymy przy każdym waypoincie animacji z tego,
 * jak postać jest ułożona TERAZ. Zmiana pozycji z head-down na belly zmienia
 * kierunek celujący, więc wychodzi inny heading, a postać dalej patrzy do środka.
 *
 * ## Który kierunek ciała celuje
 *
 * Zmierzone na czterech kategoriach (składowa pozioma kierunku):
 *
 *   pozycja    | oś biodra->głowa | wzrok
 *   belly      |       0,94       | 1,00
 *   back       |       0,99       | 0,52
 *   sit        |       0,10       | 1,00
 *   head-down  |       0,09       | 0,78
 *
 * Stąd reguła: ciało leżące poziomo celuje OSIĄ (czyli głową), stojące pionowo
 * celuje WZROKIEM (czyli twarzą). Próg 0,5 wypada w luce między 0,10 a 0,94.
 *
 * Przy back-fly te dwa kierunki są przeciwne — zawodnik jest wygięty i patrzy
 * za siebie — więc celowanie wzrokiem obróciłoby go o 180 stopni. To jest powód,
 * dla którego wybór nie może być „zawsze wzrok".
 */

/** Powyżej tyle składowej poziomej oś ciała nadaje się do celowania. */
const AXIS_HORIZONTAL_MIN = 0.5;

/**
 * Kąt kierunku celującego przy `heading = 0`, liczony od +Z w stronę +X —
 * tak samo jak `heading`, więc heading wskazujący cel to różnica dwóch kątów.
 *
 * Cache po tożsamości pozy: `applyOverrides` tworzy nowy obiekt przy każdej
 * zmianie, a bez cache'u szłoby to przez `buildRig` 60 razy na sekundę — a
 * `rig.js` wprost ostrzega, że `buildRig` alokuje i nie jest do pętli waypointów.
 */
const fronts = new WeakMap();

export function frontAngle(pose) {
  if (fronts.has(pose)) return fronts.get(pose);

  const rig = buildRig(pose);
  const axis = rig.position.head.clone().sub(rig.position.pelvis).normalize();
  const chosen = Math.hypot(axis.x, axis.z) >= AXIS_HORIZONTAL_MIN ? axis : gazeDirection(rig);

  // Kierunek bez składowej poziomej nie ma czego celować — wtedy heading
  // zostaje ten z waypointu, zamiast cichego zera obracającego postać przypadkowo.
  const angle =
    Math.hypot(chosen.x, chosen.z) < 1e-6 ? null : Math.atan2(chosen.x, chosen.z);

  fronts.set(pose, angle);
  return angle;
}

/** Kąt od flyera do celu, w tej samej konwencji co `frontAngle`. */
export function angleTo(from, target) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  if (dx * dx + dz * dz < 1e-12) return null; // flyer stoi dokładnie w celu
  return Math.atan2(dx, dz);
}

/**
 * `heading`, przy którym kierunek celujący postaci wskazuje `target`.
 * `null` znaczy „nie ma czego rozwiązać" — wołający zostawia wtedy swój heading.
 */
export function headingTo(pose, from, target, { away = false } = {}) {
  const front = frontAngle(pose);
  const want = angleTo(from, target);
  if (front === null || want === null) return null;
  return THREE.MathUtils.radToDeg(want - front + (away ? Math.PI : 0));
}
