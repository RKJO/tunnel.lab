import { NODE_BONES, boneOf } from './retarget.js';

// Partie suwaków z uchwytami; muszą się zgadzać z etykietami w `SECTIONS` (tunable.js).
const T = 'Tors i głowa';
const R = 'Ramiona';
const N = 'Miednica i nogi';

export const PARTS = [T, R, N];

/**
 * Uchwyty do chwytania kończyn w scenie.
 *
 * `[staw celowany, punkt uchwytu, partia]` — uchwyt siedzi na KOŃCU kończyny, którą się
 * celuje: łapiesz łokieć, żeby ustawić ramię, i dłoń, żeby ustawić przedramię.
 * To odpowiada temu, co się robi rękami przy kursancie.
 *
 * Partia to nazwa sekcji suwaków (`TUNABLE_GROUPS`): scena pokazuje uchwyty tylko tej
 * partii, która jest rozwinięta w kroku „Pozycja ciała" (właściciel 2026-10-12). „Ciało"
 * nie ma uchwytów — to ułożenie całej pozycji, nie kończyny.
 *
 * Tabela leży w osobnym module, a nie w PoseHandles.jsx, żeby mógł ją
 * przeczytać weryfikator: bez przeglądarki nikt nie zobaczy, że uchwyt osiadł
 * w złym miejscu, więc sprawdzamy to liczbowo.
 */
export const HANDLES = [
  ['shoulder_left', 'elbow_left', R],
  ['elbow_left', 'wrist_left', R],
  ['wrist_left', 'hand_left', R],
  ['shoulder_right', 'elbow_right', R],
  ['elbow_right', 'wrist_right', R],
  ['wrist_right', 'hand_right', R],
  ['hip_left', 'knee_left', N],
  ['knee_left', 'ankle_left', N],
  ['ankle_left', 'foot_left', N],
  ['hip_right', 'knee_right', N],
  ['knee_right', 'ankle_right', N],
  ['ankle_right', 'foot_right', N],
  ['neck', 'headTop', T],
  // Miednicy celowo nie ma: jest korzeniem rigu, więc jej kąt obracał CAŁĄ
  // sylwetkę — to samo, co sekcja „Ciało" (`body` pozycji), tylko drugim zapisem.
  //
  // Kręgosłup to teraz trzy NIEZALEŻNE odcinki (joints.js), więc dawny jeden
  // uchwyt na waypoincie (chwytany, żeby zgiąć całe plecy naraz) rozdzielił się na
  // dwa — dół i środek. Górny odcinek (spineC — klatka piersiowa/kark) celowo
  // NIE dostaje własnego uchwytu w scenie: jego naturalny punkt (`neck`)
  // wypada 0,28 m od uchwytu głowy, czyli praktycznie w tym samym miejscu —
  // to ta sama usterka, której dawny, jeden uchwyt kręgosłupa już raz unikał
  // stawiając się na waypoincie zamiast u nasady szyi. Steruje się nim suwakiem
  // w panelu ("Góra pleców: łuk").
  ['spineA', 'spineB', T],
  ['spineB', 'spineC', T],
];

/** Uchwyty jednej partii; dla „Ciała" albo `null` (nic nie rozwinięte) — pusta lista. */
export const handlesOf = (part) => HANDLES.filter((h) => h[2] === part);

/** Każdy węzeł, który uchwyty muszą umieć znaleźć na modelu. */
export const HANDLE_NODES = [...new Set(HANDLES.flatMap(([aim, tip]) => [aim, tip]))];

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
