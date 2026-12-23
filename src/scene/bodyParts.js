import * as THREE from 'three';
import { NODE_BONES, boneOf } from './retarget.js';

/**
 * Części ciała, które klika się na scenie (Laboratorium, sesja 10).
 *
 * `group` to partia suwaków (`TUNABLE_GROUPS`), `joints` stawy, których suwaki część pokazuje, a `nodes`
 * punkty szkieletu, po których poznaje się klik; pierwszy z nich niesie biały znacznik zaznaczenia. `cue` łapie
 * zdania ze wskazówek pozycji (`pose.cues`), które mówią o tej części.
 */
export const BODY_PARTS = {
  head: { label: 'Głowa', group: 'Głowa i ramiona', joints: ['head'], nodes: ['head', 'neck', 'headTop'], cue: /głow|brod|wzrok|patrz/i },
  shoulder: { label: 'Barki i ramiona', group: 'Głowa i ramiona', joints: ['clavicle', 'shoulder'], nodes: ['shoulder'], cue: /rami|bark|ręce/i, sided: true },
  elbow: { label: 'Łokcie', group: 'Głowa i ramiona', joints: ['elbow'], nodes: ['elbow'], cue: /łok/i, sided: true },
  wrist: { label: 'Nadgarstki', group: 'Głowa i ramiona', joints: ['wrist'], nodes: ['wrist', 'hand'], cue: /dło[nń]/i, sided: true },
  torso: { label: 'Tors', group: 'Tors', joints: ['spineUpper', 'spineMid', 'spineLower'], nodes: ['spineB', 'spineA', 'spineC'], cue: /łuk|dish|klatk|plec|tułów|ciało|garb|kul/i },
  pelvis: { label: 'Miednica', group: 'Biodra i nogi', joints: ['pelvis'], nodes: ['pelvis'], cue: /biod/i },
  hip: { label: 'Biodra', group: 'Biodra i nogi', joints: ['hip'], nodes: ['hip'], cue: /nogi|nóg|uda|biod/i, sided: true },
  knee: { label: 'Kolana', group: 'Biodra i nogi', joints: ['knee'], nodes: ['knee'], cue: /kolan/i, sided: true },
  ankle: { label: 'Stopy', group: 'Biodra i nogi', joints: ['ankle'], nodes: ['ankle', 'foot'], cue: /stop(?!ni)|stóp|palc|pięt|śródst/i, sided: true },
};

/** Punkt odniesienia, a nie część, o której mowa: „do klatki”, „na wysokości barków”, „w stronę bioder”. */
const REFERENCE = /(^|\s)(za|do|od|nad|niż|przed|poniżej|stronę|szerokość|wysokości|linii) \S+/gi;

/** Zdania ze wskazówek pozycji o tej części ciała. */
export const cuesFor = (part, cues = []) => cues.filter((c) => BODY_PARTS[part].cue.test(c.replace(REFERENCE, '')));

const sidesOf = ({ sided }) => (sided ? ['_left', '_right'] : ['']);

/** Kości modelu, na których stoi znacznik części: jedna albo para lewa/prawa. */
export const markerBones = (bones, part) =>
  sidesOf(BODY_PARTS[part]).map((side) => boneOf(bones, NODE_BONES[BODY_PARTS[part].nodes[0] + side])).filter(Boolean);

const at = new THREE.Vector3();

/** Część ciała najbliższa punktowi trafienia w model: klik w pół przedramienia bierze bliższy staw. */
export function partAt(bones, point) {
  let best = null;
  let bestDistance = Infinity;
  for (const [part, def] of Object.entries(BODY_PARTS)) {
    for (const node of def.nodes.flatMap((n) => sidesOf(def).map((side) => n + side))) {
      const distance = boneOf(bones, NODE_BONES[node])?.getWorldPosition(at).distanceTo(point) ?? Infinity;
      if (distance < bestDistance) [best, bestDistance] = [part, distance];
    }
  }
  return best;
}

/** Tyle pikseli palec albo mysz może się przesunąć, żeby to dalej był klik, a nie obrót sceny. */
const TAP_SLOP = 6;

/**
 * Pilnuje jednego naciśnięcia: `still` gaśnie, gdy wskaźnik odjechał dalej niż `TAP_SLOP`, także gdy potem
 * wrócił (R3F liczy tylko odległość początku od końca, więc kółko myszą uznałby za klik).
 */
export function watchPress({ clientX, clientY }) {
  const press = { still: true };
  const gesture = new AbortController();
  const { signal } = gesture;
  window.addEventListener('pointermove', (e) => {
    if (Math.hypot(e.clientX - clientX, e.clientY - clientY) > TAP_SLOP) press.still = false;
  }, { signal });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => gesture.abort(), { signal });
  return press;
}
