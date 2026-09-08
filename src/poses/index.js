import { bellyNeutral } from './belly/neutral.js';
import { sitNeutral } from './sit/neutral.js';

/**
 * Katalog pozycji. Docelowo ~35 rekordów z Poziomu 1 taksonomii IBA
 * (02-Tunnel-Visualization/figures-taxonomy.md w vaulcie).
 *
 * Dopisanie pozycji = dopisanie pliku i jednej linijki tutaj.
 */
export const POSES = [bellyNeutral, sitNeutral];

export const DEFAULT_POSE_ID = bellyNeutral.id;

export const findPose = (id) => POSES.find((p) => p.id === id) ?? POSES[0];
