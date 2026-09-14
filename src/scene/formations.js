/**
 * Konfiguracje formacji: ile flyerów naraz i skąd zaczynają względem siebie.
 *
 * Sztywno 1 / 2 / 4 — tak jak działy 2-way i 4-way w katalogu (`docs/plan.md`),
 * nie dowolne N. Rozstaw to punkt startowy do doprecyzowania ręcznie, nie
 * gotowa figura: komora ma 1,19 m użytecznego promienia (`CHAMBER.radius -
 * FLYER_REACH_H`), więc cztery pełne sylwetki i tak stoją ciasno.
 */
export const FORMATION_COUNTS = [1, 2, 4];

export const FORMATION_PRESETS = {
  1: [{ x: 0, z: 0 }],
  2: [
    { x: -0.4, z: 0 },
    { x: 0.4, z: 0 },
  ],
  4: [
    { x: 0, z: -0.45 },
    { x: -0.45, z: 0 },
    { x: 0.45, z: 0 },
    { x: 0, z: 0.45 },
  ],
};
