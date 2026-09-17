import { clipDuration } from '../anim/clip.js';

/**
 * Ile numerowanych znaczników mieści się na ekranie naraz (właściciel).
 *
 * Wzorce potrafią wstawić kilkadziesiąt waypointów jednym kliknięciem („Krąg"),
 * a wtedy znaczniki zlewały się w nieklikalną kreskę. Wcześniej ratował to tryb
 * „gęsty": powyżej 20 waypointów znikały znaczniki, a zostawał pasek gęstości
 * plus rozwijana lista numerów — czyli przy długim torze traciło się dokładnie
 * to, po co timeline istnieje. Teraz pasek po prostu ROŚNIE poza widoczną
 * szerokość i przewija się w bok: znaczniki zawsze mają te same 1/15 szerokości
 * na sztukę, klikalne niezależnie od długości toru.
 */
export const VISIBLE_WAYPOINTS = 15;

/**
 * Pozycje znaczników waypointów na timeline, jako procent szerokości toru.
 *
 * Gdy tor jest zamknięty w pętlę (`clip.closed`), `clipDuration` dolicza
 * realne przęsło powrotne z ostatniego waypointu na pierwszy (patrz
 * `meanSpan`/`clipDuration` w anim/clip.js) — to nie ozdobnik, tor faktycznie
 * przez ten czas interpoluje z powrotem do waypointu 1 przy odtwarzaniu w pętli
 * (Scene.jsx zawija czas dopiero po `clipDuration`, nie po czasie ostatniego
 * waypointu). Na timeline pokazujemy je PODZIELONE: pół przęsła przed waypointem 1,
 * pół za ostatnim — jak na okręgu przeciętym w miejscu szwu N→1 (właściciel).
 * Bez pętli `closeSpan` wychodzi 0 i znaczniki wracają na same krańce.
 */
export function computeTrackTicks(clip) {
  const waypoints = clip.waypoints;
  const start = waypoints[0].t;
  // `|| 1` chroni przed dzieleniem przez zero przy jednym waypoincie — TrackBar
  // i tak nie renderuje wtedy timeline'u (patrz `clipDuration(clip) <= 0`),
  // ale funkcja ma zostać bezpieczna sama w sobie.
  const openDuration = waypoints[waypoints.length - 1].t - start || 1;
  const duration = clipDuration(clip) || openDuration;
  const closeSpan = duration - openDuration;
  /*
   * Szerokość paska w procentach jego widocznego okna: przy 15 waypointach albo
   * mniej mieści się w całości (100%), przy 30 jest dwa razy szerszy i połowa
   * czeka za krawędzią. `pct` liczy się jak dotąd — względem CAŁEGO paska —
   * więc znaczniki i gałka suwaka zostają zgodne, a przewijanie tylko
   * przesuwa okno.
   */
  const widthPct = Math.max(100, (waypoints.length / VISIBLE_WAYPOINTS) * 100);
  const pct = (t) => ((t + closeSpan / 2) / duration) * 100;
  const ticks = waypoints.map((k, i) => ({
    index: i,
    pct: pct(k.t - start),
    hasTune: Boolean(k.tune),
    label: String(i + 1),
  }));
  return { ticks, widthPct, duration, closeSpan, pct };
}
