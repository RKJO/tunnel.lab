/**
 * Parametry pozy dostępne do strojenia na żywo.
 *
 * Sens tego pliku: dokładność pozycji zna instruktor, nie kod. Zamiast zgadywać
 * kąty w plikach, ustawia się je suwakami na modelu i dopiero wynik trafia do
 * `belly/*.js`. Etykiety są w języku briefingu, nie w nazwach stawów.
 *
 * Zakresy są celowo szersze niż anatomia — lepiej pozwolić przesadzić i
 * zobaczyć, gdzie jest granica, niż odciąć poprawną wartość.
 */
export const TUNABLE = [
  { path: 'body.pitch', label: 'Orientacja ciała', min: -180, max: 180, hint: '0 sit · 90 belly · 180 head-down · -90 back' },
  { path: 'body.roll', label: 'Przechył', min: -60, max: 60 },
  { path: 'body.yaw', label: 'Obrót', min: -180, max: 180 },
  { path: 'joints.spine.arch', label: 'Łuk pleców', min: -40, max: 70 },
  { path: 'joints.neck.pitch', label: 'Głowa', min: -60, max: 100, hint: 'wyżej = patrzysz dalej przed siebie' },
  { path: 'joints.shoulder.abduct', label: 'Ramiona w bok', min: 0, max: 180 },
  { path: 'joints.shoulder.forward', label: 'Ramiona w przód', min: -90, max: 90 },
  { path: 'joints.elbow.bend', label: 'Łokcie', min: -30, max: 150 },
  { path: 'joints.hip.spread', label: 'Rozstaw nóg', min: 0, max: 70 },
  { path: 'joints.hip.extend', label: 'Biodra', min: -110, max: 70 },
  { path: 'joints.knee.bend', label: 'Kolana', min: 0, max: 140 },
];

export function getAt(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}

/** Kopia `pose` z nadpisanymi ścieżkami. Nie mutuje wejścia. */
export function applyOverrides(pose, overrides) {
  if (!overrides || Object.keys(overrides).length === 0) return pose;

  const out = { ...pose, body: { ...pose.body }, joints: { ...pose.joints } };

  for (const [path, value] of Object.entries(overrides)) {
    const keys = path.split('.');
    let node = out;
    for (let i = 0; i < keys.length - 1; i++) {
      node[keys[i]] = { ...node[keys[i]] };
      node = node[keys[i]];
    }
    node[keys.at(-1)] = value;
  }

  return out;
}

/** Zrzut pozy jako fragment pliku — do wklejenia w poses/<kategoria>/*.js */
export function poseToSource(pose) {
  const n = (v) => Math.round(v * 10) / 10;
  const j = pose.joints;

  return [
    `  body: { pitch: ${n(pose.body.pitch)}, roll: ${n(pose.body.roll)}, yaw: ${n(pose.body.yaw)} },`,
    '',
    '  joints: {',
    `    spine: { arch: ${n(j.spine.arch)} },`,
    `    neck: { pitch: ${n(j.neck.pitch)} },`,
    `    shoulder: { abduct: ${n(j.shoulder.abduct)}, forward: ${n(j.shoulder.forward)} },`,
    `    elbow: { bend: ${n(j.elbow.bend)} },`,
    `    hip: { spread: ${n(j.hip.spread)}, extend: ${n(j.hip.extend)} },`,
    `    knee: { bend: ${n(j.knee.bend)} },`,
    '  },',
  ].join('\n');
}
