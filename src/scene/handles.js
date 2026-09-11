import { NODE_BONES, boneOf } from './retarget.js';

/**
 * Uchwyty do chwytania kończyn w scenie.
 *
 * `[staw celowany, punkt uchwytu]` — uchwyt siedzi na KOŃCU kończyny, którą się
 * celuje: łapiesz łokieć, żeby ustawić ramię, i dłoń, żeby ustawić przedramię.
 * To odpowiada temu, co się robi rękami przy kursancie.
 *
 * Tabela leży w osobnym module, a nie w PoseHandles.jsx, żeby mógł ją
 * przeczytać weryfikator: bez przeglądarki nikt nie zobaczy, że uchwyt osiadł
 * w złym miejscu, więc sprawdzamy to liczbowo.
 */
export const HANDLES = [
  ['shoulder_left', 'elbow_left'],
  ['elbow_left', 'wrist_left'],
  ['wrist_left', 'hand_left'],
  ['shoulder_right', 'elbow_right'],
  ['elbow_right', 'wrist_right'],
  ['wrist_right', 'hand_right'],
  ['hip_left', 'knee_left'],
  ['knee_left', 'ankle_left'],
  ['ankle_left', 'foot_left'],
  ['hip_right', 'knee_right'],
  ['knee_right', 'ankle_right'],
  ['ankle_right', 'foot_right'],
  ['neck', 'headTop'],
  // Miednicy celowo nie ma: jest korzeniem rigu, więc jej kąt obracał CAŁĄ
  // sylwetkę — to samo, co sekcja „Ciało" (`body` pozycji), tylko drugim zapisem.
  // Uchwyt kręgosłupa siedzi na KLATCE, nie u nasady szyi. Nasada szyi wypada
  // 0,28 m od uchwytu głowy, czyli praktycznie w tym samym miejscu, i wygląda
  // jakby uchwytu kręgosłupa nie było. Klatka jest 0,40 m od głowy i jest
  // naturalną dźwignią do wyginania pleców.
  ['spineA', 'spineC'],
];

/** Każdy węzeł, który uchwyty muszą umieć znaleźć na modelu. */
export const HANDLE_NODES = [...new Set(HANDLES.flat())];

/**
 * Kości modelu pod uchwytami: węzeł -> kość.
 *
 * `missing` istnieje po to, żeby podmiana modelu na inny szkielet krzyczała,
 * zamiast po cichu cofnąć uchwyty na rig referencyjny. Dokładnie tak wyglądała
 * usterka, którą ten kod naprawia: uchwyty stały w miejscach z rigu, oddalonych
 * od stawów modelu o 7-13 cm, a nic tego nie zgłaszało.
 *
 * Brak mapy kości (model jeszcze się ładuje) to nie awaria — wtedy `missing`
 * jest puste, a wołający bierze rig referencyjny, czyli to samo, co rysuje
 * proteza na ekranie.
 */
export function handleBones(bones) {
  const found = {};
  const missing = [];
  if (!bones) return { found, missing };

  for (const node of HANDLE_NODES) {
    const boneName = NODE_BONES[node];
    const bone = boneName ? boneOf(bones, boneName) : null;
    if (bone) found[node] = bone;
    else missing.push(boneName ? `${node} (${boneName})` : node);
  }

  return { found, missing };
}
