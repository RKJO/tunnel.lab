import { definePose } from '../schema.js';

/**
 * Belly Forward — IBA Flyer Level 1 (Belly Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Belly: zmienione
 * są tylko kąty, których wymaga ruch do przodu (w stronę głowy). Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: proste nogi dają więcej oporu z tyłu ciała, więc nogi idą w górę,
 * a głowa lekko w dół. Pochylone tak ciało działa jak skośna płyta: odpycha
 * powietrze do tyłu i samo jedzie do przodu. Ręce zgarnięte do tyłu zabierają
 * opór z przodu i wzmacniają to pochylenie.
 */
export const bellyForward = definePose({
  id: 'belly-forward',
  name: 'Belly Forward',
  orientation: 'belly',

  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    // Łuk bez zmian — to on trzyma biodra najniżej, niezależnie od kierunku.
    spineLower: { arch: 9 },
    spineMid: { arch: 8 },
    spineUpper: { arch: 5 },
    head: { pitch: 70 },
    clavicle: { lift: 6 },
    // abduct 85 -> 65: ramiona zgarnięte do tyłu, w stronę bioder, żeby było
    // mniej oporu z przodu. forward 25 -> 15: przy mniejszym abduct łokcie
    // opadają w siatkę, a tak zostają na wysokości barków.
    shoulder: { abduct: 65, forward: 15, twist: 80 },
    // 95 -> 80: przedramiona idą bardziej w bok, dłonie nie są już przed twarzą.
    elbow: { bend: 80 },
    hip: { spread: 22, extend: 8 },
    // 32 -> 8: to jest główny „silnik” ruchu do przodu. Proste nogi mają
    // więcej oporu, więc unoszą się i pochylają ciało głową w dół.
    knee: { bend: 8 },
    // 20 -> 30: palce wyciągnięte, stopa przedłuża linię prostej nogi.
    ankle: { point: 30 },
  },

  cues: [
    'Wyprostuj nogi w kolanach — to one pchają cię do przodu.',
    'Ręce lekko zgarnięte do tyłu, łokcie na wysokości barków.',
    'Łuk zostaje jak w neutral — nie siadaj w biodrach.',
    'Palce stóp wyciągnięte.',
  ],
});
