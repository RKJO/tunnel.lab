/**
 * Gdzie wolno stać kamerze (właściciel 2026-12-30: „nie powinno być widać tego, co jest pod podłogą i nad sufitem"
 * i „nic nie powinno zasłaniać tunelu"). Sala to pudełko (od +X kończy się przed trybuną); do tego słup nad siatką, w środku komory, dla ujęcia Góra.
 */
const COLUMN = { radius: 1.85, top: 7.25 };
/** Sufit sali (`uklad.py`): raster 4,6 m, płyty 3,9 m za linią x = 9,4 i skosem, gładki pas 3,7 m od z = 8. */
const hallRoof = (x, z) => {
  if (z > 7.9) return 3.5;
  if (x > 9.3 || (z > 2.5 && x > 9.4 - ((z - 2.6) * 3.4) / 5.4 - 0.15)) return 3.65;
  return 4.3;
};
const HALL_BOX = { x: [-12.4, 10.8], z: [-9.2, 11.2], y: hallRoof };

export const ROOMS = {
  // Ośmiokąt hali w Tunelu ma apotemę 12,9 m; wyżej niż szyba lej nad komorą zasłaniałby jej wnętrze.
  wood: { radius: 12.5, y: () => 4.9 },
  lobby: HALL_BOX,
  event: HALL_BOX,
};

/** Cel orbity trzyma się komory: przesunięcie dwoma palcami nie wyprowadza jej za ścianę. */
export const TARGET_ROOM = { radius: 3, y: [0.2, 4.4] };

export const inColumn = ({ x, y, z }, room) => y > room.y(x, z) && Math.hypot(x, z) < COLUMN.radius;

/** Droga od celu do ściany wzdłuż promienia; `up` = kamera jest w słupie, więc sufit zatrzymuje ją dopiero poza nim. */
export function reach(target, dir, room, up = false) {
  let far = Infinity;
  if (room.radius) {
    const a = dir.x * dir.x + dir.z * dir.z;
    const b = target.x * dir.x + target.z * dir.z;
    const c = target.x * target.x + target.z * target.z - room.radius * room.radius;
    if (a > 1e-9) far = (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a;
  } else {
    for (const k of ['x', 'z']) {
      if (Math.abs(dir[k]) > 1e-6) far = Math.min(far, (room[k][dir[k] > 0 ? 1 : 0] - target[k]) / dir[k]);
    }
  }
  if (dir.y > 1e-6) {
    const roof = room.y(target.x, target.z);
    const atRoof = (roof - target.y) / dir.y;
    const through = up && Math.hypot(target.x + dir.x * atRoof, target.z + dir.z * atRoof) < COLUMN.radius;
    far = Math.min(far, through ? columnReach(target, dir) : Math.max(atRoof, 0));
  }
  return Math.max(far, 0.5);
}

function columnReach(target, dir) {
  const a = dir.x * dir.x + dir.z * dir.z;
  const b = target.x * dir.x + target.z * dir.z;
  const c = target.x * target.x + target.z * target.z - COLUMN.radius * COLUMN.radius;
  const side = a > 1e-9 ? (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a : Infinity;
  return Math.min(side, (COLUMN.top - target.y) / dir.y);
}

/** Kadr, który nie mieści się w sali, schodzi niżej i bliżej, ale patrzy w ten sam punkt z tej samej strony. */
export function fit(position, target, room) {
  const d = { x: position.x - target.x, y: position.y - target.y, z: position.z - target.z };
  const far = Math.hypot(d.x, d.y, d.z);
  const flat = Math.hypot(d.x, d.z);
  const up = inColumn(position, room);
  const top = room.y(position.x, position.z) - target.y;
  if (!up && d.y > top && flat > 1e-6) {
    const k = Math.sqrt(Math.max(far * far - top * top, 1e-6)) / flat;
    Object.assign(d, { x: d.x * k, y: top, z: d.z * k });
  }
  const dir = { x: d.x / far, y: d.y / far, z: d.z / far };
  const near = Math.min(far, reach(target, dir, room, up));
  return { x: target.x + dir.x * near, y: target.y + dir.y * near, z: target.z + dir.z * near };
}
