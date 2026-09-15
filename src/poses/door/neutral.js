import { definePose } from '../schema.js';

/**
 * Neutral Door — stanie przy drzwiach tunelu, ręce skrzyżowane na piersi.
 *
 * Poza kategorii lotu (belly/back/sit/head-down) — to punkt startowy PRZED
 * lotem, nie orientacja w locie. `body.pitch: 0` to ten sam surowy obrót co
 * "sit" (patrz schema.js), ale bez pracy stawów lotu: nogi proste, biodra
 * na szerokość barków, ręce złożone zamiast rozłożonych do chwytania
 * powietrza. Stąd osobna kategoria, nie wariant "sit".
 *
 * Ramiona są symetryczne (jak każda inna poza w tym katalogu — `mirror:true`
 * nie pozwala rękom na osobne kąty), więc to złożenie rąk na piersi "przed
 * siebie", nie dosłowne splecenie jednej ręki nad drugą.
 */
export const doorNeutral = definePose({
  id: 'door-neutral',
  name: 'Neutral Door',
  category: 'door',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    clavicle: { lift: 3 },
    // forward trzymany pod 45: zmierzone (verify-poses.mjs), że w okolicy
    // 45-50 przy tym abduct uchwyt sceny dla shoulder->elbow traci precyzję
    // solvera (nawet 20 st. błędu) — wąskie okno, nieznane wcześniej, bo
    // żadna wcześniejsza poza w katalogu tam nie wpadała. Poniżej 45 czysto.
    shoulder: { abduct: 45, forward: 40, twist: 20 },
    // 100, nie 130 — 130 to sztywno wpisana wartość testowa w
    // verify-poses.mjs (asymmetryCheck), zgodność byłaby fałszywym zerem.
    elbow: { bend: 100 },
    wrist: { bend: -15, twist: 20 },
    hip: { spread: 8 },
  },

  cues: [
    'Stopy na szerokość barków, ciężar równo na obu nogach.',
    'Ręce złożone na piersi, łokcie nisko — to poza czekania, nie lotu.',
    'Wzrok prosto w tunel.',
  ],
});
