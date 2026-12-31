/**
 * Gdzie wolno stać kamerze. Nisko: w sali, przed ścianami. Wysoko: gdzie chce, a dach się wtedy otwiera i sala jest
 * makietą widzianą z góry (właściciel 2026-12-31: „móc odjechać dalej i przede wszystkim zobaczyć od góry"; dzień
 * wcześniej: „nie widać nic pod podłogą" i „nic nie zasłania tunelu").
 */
/** Sufit sali (`uklad.py`): raster 4,6 m, płyty 3,9 m za linią x = 9,4 i skosem, gładki pas 3,7 m od z = 8. */
const hallRoof = (x, z) => {
  if (z > 7.9) return 3.5;
  if (x > 9.3 || (z > 2.5 && x > 9.4 - ((z - 2.6) * 3.4) / 5.4 - 0.15)) return 3.65;
  return 4.3;
};
// Od +X kończy się przed trybuną.
const HALL_BOX = { x: [-12.4, 10.8], z: [-9.2, 11.2], roof: hallRoof };

export const ROOMS = { lobby: HALL_BOX, event: HALL_BOX };

/** Cel orbity trzyma się komory: przesunięcie dwoma palcami nie wyprowadza jej za ścianę. */
export const TARGET_ROOM = { radius: 3, y: [0.2, 4.4] };

/** Tą wysokością nad ścianą kamera wyjeżdża z sali: ściany mają 4,6 m. */
const OVER = 5.6;
/** O ile radianów unosi kamerę każdy metr oddalania, gdy stoi już przy ścianie. */
const LIFT = 0.09;

/** Czy dach ma być otwarty; `open` = jest otwarty teraz (zapas, żeby nie mrugał na progu). */
export const roofOpen = ({ x, y, z }, room, open) => y > room.roof(x, z) - (open ? 0.2 : 0);

/** Ile metrów w poziomie jest od celu do ściany w kierunku (dx, dz). */
function wall(target, dx, dz, room) {
  const n = Math.hypot(dx, dz) || 1;
  const along = (k, d) => (Math.abs(d) > 1e-6 ? (room[k][d > 0 ? 1 : 0] - target[k]) / d : Infinity);
  return Math.min(along('x', dx / n), along('z', dz / n));
}

/**
 * Miejsce kamery po uwzględnieniu ścian. `out` = była już nad salą (wtedy obrót nie wpycha jej do środka, tylko unosi),
 * `pulled` = właśnie się oddala (przy ścianie zamienia się to na wznoszenie).
 */
export function settle(position, target, room, { out = false, pulled = false } = {}) {
  const d = { x: position.x - target.x, y: position.y - target.y, z: position.z - target.z };
  const flat = Math.hypot(d.x, d.z);
  const w = wall(target, d.x, d.z, room);
  if (flat <= w || flat < 1e-6) return { ...point(position), out: false };
  const enough = Math.atan2(OVER - target.y, w);
  const el = Math.atan2(d.y, flat);
  if (el >= enough - 1e-6) return { ...point(position), out: true };
  const place = (far, e) => {
    const k = (far * Math.cos(e)) / flat;
    return { x: target.x + d.x * k, y: target.y + far * Math.sin(e), z: target.z + d.z * k };
  };
  const far = Math.hypot(flat, d.y);
  if (out) return { ...place(far, enough), out: true };
  const up = pulled ? Math.min(enough, el + (far - w / Math.cos(el)) * LIFT) : el;
  return { ...place(w / Math.cos(up), up), out: false };
}

const point = ({ x, y, z }) => ({ x, y, z });
