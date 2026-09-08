import { definePose } from '../schema.js';

/**
 * Neutral Belly Position — IBA Flyer Level 1, pierwsza z sześciu pozycji
 * Milestone 1.
 *
 * Kąty są wartościami startowymi do strojenia na oko, nie pomiarem. Ich
 * poprawienie to zmiana liczby w tym pliku — bez Blendera, bez re-eksportu.
 */
export const bellyNeutral = definePose({
  id: 'belly-neutral',
  name: 'Neutral Belly Position',
  category: 'belly',

  // Brzuch do dołu. Reszta pozy jest opisana tak, jakby postać stała.
  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    // Wyprost szyi + łuk piersiowy razem dają ~78 st. odchylenia głowy od osi
    // ciała. Przy brzuchu w dół to znaczy, że wzrok idzie prawie poziomo w
    // przód — czyli dokładnie to, co mówi cue niżej.
    spine: { arch: 20 },
    neck: { pitch: 58 },
    shoulder: { abduct: 88, forward: 12 },
    elbow: { bend: 92 },
    hip: { spread: 22, extend: 10 },
    knee: { bend: 46 },
  },

  cues: [
    'Łuk w plecach — biodra najniżej, klatka i kolana wyżej.',
    'Ramiona na wysokości barków, łokcie zgięte pod kątem prostym.',
    'Nogi rozstawione na szerokość bioder, kolana zgięte.',
    'Broda w górę, patrzysz przed siebie, nie w siatkę.',
  ],
});
