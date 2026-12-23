/**
 * Kadr Laboratorium: płótno zachodzi pod panele. Ujęcia (cały tunel, wysokość oka sędziego) są ułożone dla wolnego
 * miejsca między nimi, więc `zoom` zmniejsza obraz do jego wysokości, a przesunięcie stawia środek kadru w jego
 * środku. Pod górnym rzędem widać dalszy ciąg tej samej hali. `free` w pikselach od rogu płótna.
 */
export function labFrame(free, size) {
  return {
    zoom: Math.max(free.height, 1) / size.height,
    x: size.width / 2 - (free.left + free.width / 2),
    y: size.height / 2 - (free.top + free.height / 2),
  };
}

/** Głowa stojącego flyera, który nie wylatuje z bliskiego kadru „Swobodnej” (`LAB_VIEW`). */
const CLOSE_MAX_Y = 1.6;

/** Czy wczytany lot mieści się w bliskim kadrze: jeden flyer i cały Tor nisko nad siatką. */
export const fitsClose = (count, clip) => count === 1 && clip.waypoints.every((w) => w.at.y <= CLOSE_MAX_Y);
