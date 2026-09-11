/**
 * JSON Schema dla pozycji i toru — GENEROWANY, nie pisany ręcznie.
 *
 * Reguły żyją w kodzie: `JOINT_GROUPS` mówi, jakie są stawy i kąty, `FACINGS`
 * — jakie są zwroty, `CATEGORIES` — jakie kategorie. Ręcznie pisany schemat
 * rozjechałby się z nimi przy pierwszym nowym stawie, i to po cichu: backend
 * przyjąłby dane, których klient nie umie narysować.
 *
 * Schemat jest wspólnym kontraktem klienta i backendu (Django waliduje nim
 * `data` przed zapisem), więc leży w repo jako plik, a `npm run verify`
 * pilnuje, że plik jest świeży.
 *
 *   node scripts/gen-schema.mjs           # zapisz schema/*.json
 *   node scripts/gen-schema.mjs --check   # tylko sprawdź świeżość (exit 1)
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JOINT_GROUPS } from '../src/poses/joints.js';
import { CATEGORIES, BODY_AXES } from '../src/poses/schema.js';
import { FACINGS } from '../src/anim/clip.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'schema');

export const FILES = {
  'pose.schema.json': poseSchema,
  'clip.schema.json': clipSchema,
};

/** Kąty jednej grupy: dokładnie te, które zna `rot`, i żadnych innych. */
const angles = (def) => ({
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(def.rot.map(([angle]) => [angle, { type: 'number' }])),
});

const groupsOf = (groups, only = () => true) => ({
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(
    Object.entries(groups)
      .filter(([group, def]) => only(group, def))
      .map(([group, def]) => [group, angles(def)])
  ),
});

const bodyAxes = (required) => ({
  type: 'object',
  additionalProperties: false,
  ...(required ? { required: [...BODY_AXES] } : {}),
  properties: Object.fromEntries(BODY_AXES.map((axis) => [axis, { type: 'number' }])),
});

const vec3 = {
  type: 'object',
  additionalProperties: false,
  required: ['x', 'y', 'z'],
  properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } },
};

/**
 * Strojenie nałożone na pozycję — fragment, nie pełny rekord: same te kąty,
 * które ktoś ruszył. `null` po stronie kasuje gałąź, tak działa zdejmowanie
 * asymetrii (`collapseSides` w tunable.js).
 */
function tuneSchema(groups) {
  const sided = groupsOf(groups, (_, def) => def.mirror);
  const joints = groupsOf(groups);
  joints.properties.left = { oneOf: [sided, { type: 'null' }] };
  joints.properties.right = { oneOf: [sided, { type: 'null' }] };

  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      body: bodyAxes(false),
      joints,
    },
  };
}

export function poseSchema(groups = JOINT_GROUPS, categories = CATEGORIES) {
  // Strony nadpisują wyłącznie stawy parzyste — ta sama reguła co w `checkSide`.
  const sided = groupsOf(groups, (_, def) => def.mirror);
  const joints = groupsOf(groups);
  joints.properties.left = sided;
  joints.properties.right = sided;

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://tunnel.lab/schema/pose.schema.json',
    title: 'Pozycja lotu',
    type: 'object',
    additionalProperties: false,
    required: ['id', 'name', 'category', 'body', 'joints'],
    properties: {
      id: { type: 'string', minLength: 1 },
      name: { type: 'string', minLength: 1 },
      category: { enum: [...categories] },
      // Orientacja ciała względem osi tunelu, w stopniach. Wszystkie trzy są
      // wymagane: brak `roll` czy `yaw` wchodzi wprost w obrót sceny jako NaN.
      body: bodyAxes(true),
      joints,
      cues: { type: 'array', items: { type: 'string' } },
    },
  };
}

export function clipSchema(facings = FACINGS, groups = JOINT_GROUPS) {
  const facing = { enum: Object.keys(facings) };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://tunnel.lab/schema/clip.schema.json',
    title: 'Tor lotu',
    type: 'object',
    additionalProperties: false,
    required: ['id', 'keys'],
    properties: {
      id: { type: 'string', minLength: 1 },
      label: { type: 'string' },
      closed: { type: 'boolean' },
      facing,
      // Punkt celowania: oś tunelu albo konkretne miejsce w komorze.
      aimAt: { oneOf: [{ const: 'axis' }, vec3] },
      keys: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['t', 'at'],
          properties: {
            t: { type: 'number' },
            at: vec3,
            /*
             * Orientacja ciała WZGLĘDEM TUNELU, w stopniach. Oś Y to oś przepływu,
             * y = 0 to siatka — pion jest zawsze pionem, więc te kąty nie zależą od
             * niczego w ciele. Obrót stawów (w tym miednicy) to inna rzecz i siedzi
             * w pozycji, nie tutaj.
             *
             * Każda oś osobno i żadna niewymagana: punkt zmiany bywa częściowy —
             * carving rusza samym `yaw`, orbita pionowa samym `pitch`.
             *
             * Bez ograniczenia zakresu. Pełne ±180 pilnują suwaki; tor złożony
             * skryptem ma prawo podać 540 i dostać ten sam obrót, a zakres
             * w schemacie odrzucałby poprawne dane.
             */
            body: {
              type: 'object',
              additionalProperties: false,
              properties: {
                pitch: { type: 'number' },
                yaw: { type: 'number' },
                roll: { type: 'number' },
              },
            },
            facing,
            heading: { type: 'number' },
            poseId: { type: ['string', 'null'] },
            tune: tuneSchema(groups),
          },
        },
      },
    },
  };
}

const text = (schema) => `${JSON.stringify(schema, null, 2)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = false;

  for (const [file, build] of Object.entries(FILES)) {
    const path = join(DIR, file);
    const fresh = text(build());
    if (check) {
      const onDisk = readFileSync(path, 'utf8');
      if (onDisk !== fresh) {
        console.error(`PRZETERMINOWANY ${file} — uruchom: node scripts/gen-schema.mjs`);
        stale = true;
      }
    } else {
      writeFileSync(path, fresh);
      console.log(`zapisano schema/${file}`);
    }
  }

  if (check && !stale) console.log('schematy świeże');
  process.exit(stale ? 1 : 0);
}
