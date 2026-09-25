import { bellyNeutral } from './belly/neutral.js';
import { backNeutral } from './back/neutral.js';
import { sitNeutral } from './sit/neutral.js';
import { headDownNeutral } from './head-down/neutral.js';
import { doorNeutral } from './door/neutral.js';

// Szkice pozycji statycznych IBA Level 1 (do poprawki przez właściciela).
import { bellyForward } from './belly/forward.js';
import { bellyBackward } from './belly/backward.js';
import { bellyUp } from './belly/up.js';
import { bellyDown } from './belly/down.js';
import { backForward } from './back/forward.js';
import { backBackward } from './back/backward.js';
import { backUp } from './back/up.js';
import { backDown } from './back/down.js';
import { backLayout } from './back/layout.js';
import { headUpForward } from './head-up/forward.js';
import { headUpBackward } from './head-up/backward.js';
import { headUpUp } from './head-up/up.js';
import { headUpDown } from './head-up/down.js';
import { headUpKneeFly } from './head-up/knee-fly.js';
import { headUpStand } from './head-up/stand.js';
import { headDownForward } from './head-down/forward.js';
import { headDownBackward } from './head-down/backward.js';
import { headDownUp } from './head-down/up.js';
import { headDownDown } from './head-down/down.js';
import { headDownFrontLayout } from './head-down/front-layout.js';

/**
 * Katalog pozycji. Docelowo ~35 rekordów z Poziomu 1 taksonomii IBA
 * (02-Tunnel-Visualization/figures-taxonomy.md w vaulcie).
 *
 * Dopisanie pozycji = dopisanie pliku i jednej linijki tutaj.
 *
 * Pięć pierwszych zostaje na swoich miejscach: weryfikator i część kodu biorą
 * pozycje po indeksie (`POSES[0]` to belly, `POSES[3]` to head-down). Szkice
 * idą za nimi, pogrupowane po orientacji.
 */
export const POSES = [
  bellyNeutral,
  backNeutral,
  sitNeutral,
  headDownNeutral,
  doorNeutral,

  bellyForward,
  bellyBackward,
  bellyUp,
  bellyDown,

  backForward,
  backBackward,
  backUp,
  backDown,
  backLayout,

  headUpForward,
  headUpBackward,
  headUpUp,
  headUpDown,
  headUpKneeFly,
  headUpStand,

  headDownForward,
  headDownBackward,
  headDownUp,
  headDownDown,
  headDownFrontLayout,
];

// Nowy flyer/tor startuje przy drzwiach, nie w pozycji lotu — właściciel:
// to punkt wyjścia przed wejściem do tunelu, nie domyślna orientacja lotu.
export const DEFAULT_POSE_ID = doorNeutral.id;
