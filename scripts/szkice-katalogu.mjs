/*
 * Szkice z katalogu biblioteki (`src/data/catalogue.json`), które da się policzyć bez nagrania → pliki dla `manage.py add_drafts`:
 * podstawowe Tory w każdej Pozycji, Figury Snake z wzorcowych linii (Solo, 2-way, 4-way) i próba S-2 pociętego na carve'y.
 *
 *   node scripts/szkice-katalogu.mjs
 *
 * Ciało w Torach to Pozycje z katalogu: droga i zwrot są policzone, a ruch rąk i nóg poprawia instruktor.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clipDuration, clipToJSON, defineClip, flightLimit, frontDeg, positionAt } from '../src/anim/clip.js';
import { wrap } from '../src/anim/orientation.js';
import { carve, line, turn } from '../src/anim/patterns.js';
import { readSnake, referenceSnake } from '../src/anim/reference.js';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';
import { applyOverrides } from '../src/poses/tunable.js';

const root = new URL('../', import.meta.url);
const SNAKES = new URL('server/library/film-drafts/2026-12-26-wzorce-snake/', root);
const OUT = new URL('server/library/film-drafts/2026-12-30-katalog/', root);
const catalogue = JSON.parse(readFileSync(new URL('src/data/catalogue.json', root), 'utf8'));
const byKey = (key) => catalogue.find((r) => r.key === key);
const baseOf = (id) => {
  const pose = POSES.find((p) => p.id === id);
  if (!pose) throw new Error(`Nie ma Pozycji ${id}`);
  return pose;
};
const poseOf = (clip, i) => {
  const { poseId, tune } = clip.waypoints[i];
  return tune ? applyOverrides(baseOf(poseId), tune) : baseOf(poseId);
};
const mm = (v) => Math.round(v * 1000) / 1000;

// --- Tory
const BODIES = { Belly: ['belly-neutral', 'belly'], Back: ['back-neutral', 'back'], 'Head up': ['sit-neutral', 'head-up'], 'Head down': ['head-down-neutral', 'head-down'] };
const UP_DOWN = 0.65; // metra w górę i w dół: pełny zasięg muskał stopami siatkę
const PERIOD = 6; // sekund tam i z powrotem: spokojne tempo nauki

/** Linia tam i z powrotem; na środku drogi pracuje Pozycja ruchu, na końcach neutralna. */
function shuttle(neutral, axis, there, back) {
  const pose = baseOf(neutral);
  const built = line({ axis, period: PERIOD, pose, limit: flightLimit(pose), ...(axis === 'vertical' && { span: UP_DOWN }) });
  const n = built.waypoints.length;
  return {
    ...built,
    waypoints: built.waypoints.map((w, i) => {
      const along = Math.cos((i / n) * 2 * Math.PI); // prędkość: + tam, − z powrotem
      return { ...w, poseId: along > 0.4 ? there : along < -0.4 ? back : neutral, ...(i === 0 && { heading: wrap(-frontDeg(pose)) }) };
    }),
  };
}
const posed = (clip, id) => ({ ...clip, waypoints: clip.waypoints.map((w, i) => (i ? w : { ...w, poseId: id })) });
const tracks = Object.entries(BODIES).flatMap(([name, [neutral, prefix]]) => {
  const pose = baseOf(neutral);
  const carving = (facing) => posed(carve({ facing, period: 5, pose, limit: flightLimit(pose) }), neutral);
  return [
    ['przód i tył', shuttle(neutral, 'forward', `${prefix}-forward`, `${prefix}-backward`)],
    ['na boki', name !== 'Head down' && shuttle(neutral, 'side', neutral, neutral)], // head down na boki: technika nieopisana
    ['obroty', posed(turn({ period: 5, waypoints: 8 }), neutral)],
    ['góra i dół', shuttle(neutral, 'vertical', `${prefix}-up`, `${prefix}-down`)],
    ...(prefix.startsWith('head') ? [['carving in-face', carving('inface')], ['carving out-face', carving('outface')]] : [['carving', carving('inface')]]),
  ]
    .filter(([, clip]) => clip)
    .map(([what, clip]) => {
      const row = byKey(`T:${name} ${what}`);
      return { ...clip, id: `katalog-${row.id.toLowerCase()}`, label: row.name, meta: { source: { catalogue: row.id } } };
    });
});

// --- Figury Snake: jeden Tor, a kolejne osoby lecą po nim z opóźnieniem
/** Odstęp, przy którym osoby mijają się na środku najdalej (biodro od biodra), co 0,02 s. Do potwierdzenia przez instruktora. */
function behind(clip, count) {
  const step = 0.02;
  const line3 = Array.from({ length: Math.floor(clipDuration(clip) / step) + 1 }, (_, i) => positionAt(clip, i * step));
  let best = { dt: 0, room: 0 };
  for (let lag = 15; lag <= 75; lag += 1) {
    let room = Infinity;
    for (let k = 1; k < count; k += 1) {
      for (let i = k * lag; i < line3.length; i += 1) {
        const [a, b] = [line3[i], line3[i - k * lag]];
        room = Math.min(room, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
      }
    }
    if (room > best.room) best = { dt: mm(lag * step), room };
  }
  return best;
}
const snakes = readdirSync(SNAKES).sort().map((file) => JSON.parse(readFileSync(new URL(file, SNAKES), 'utf8'))[0]);
const figures = snakes.flatMap((clip) =>
  [1, 2, 4].flatMap((count) => {
    const row = byKey(`D${count}:${clip.meta.source.code}`);
    if (!row) return []; // S-7 i S-8 są tylko w Solo
    const { dt } = count === 1 ? { dt: 0 } : behind(defineClip(clip), count); // linia jest wspólna, więc odstęp też
    return [{
      id: `katalog-${row.id.toLowerCase()}-wspolny`, replaces: `katalog-${row.id.toLowerCase()}`, label: count === 1 ? row.name : `${row.name}, ${count}-way`, count, group: 'snake', code: row.code, disciplines: ['dynamic'], meta: { source: { catalogue: row.id } },
      flyers: Array.from({ length: count }, (_, i) => ({ clip: clip.id, offset: { x: 0, z: 0 }, dt: mm(i * dt) })),
    }];
  })
);

// --- Próba: S-2 pocięty na carve'y przy obu przejściach przez środek
const whole = snakes.find((s) => s.meta.source.code === 'S-2');
const { marks } = referenceSnake(readSnake(defineClip(whole), { poseOf, baseOf }), { width: 1 });
const nearest = (t) => whole.waypoints.reduce((best, w, i) => (Math.abs(w.t - t) < Math.abs(whole.waypoints[best].t - t) ? i : best), 0);
const cuts = [0, nearest(marks[1]), nearest(marks[5]), whole.waypoints.length - 1];
const parts = ['carve 1, inface', 'carve 2, outface', 'carve 3, inface'].map((what, k) => {
  const own = whole.waypoints.slice(cuts[k], cuts[k + 1] + 1);
  return defineClip({ ...whole, id: `proba-s-2-${k + 1}`, label: `Próba S-2: ${what}`, waypoints: own.map((w) => ({ ...w, t: mm(w.t - own[0].t) })), meta: { source: { pattern: 1, from: 'S-2' } } });
});
const partFigures = parts.map((p) => ({ id: `${p.id}-figura`, label: p.label, count: 1, group: 'free', code: '', disciplines: [], flyers: [{ clip: p.id, offset: { x: 0, z: 0 }, dt: 0 }] }));
const sequences = [{ id: 'proba-s-2-sekwencja', label: 'Próba: S-2 z trzech carve’ów', count: 1, disciplines: [], steps: partFigures.map((f) => ({ figure: f.id, pinned: true })) }];

// Pozycje ruchu, których baza na made4.pl nie miała (wdrożenie z 30.12.2026 pominęło przez to sześć Torów).
const MISSING = [
  'belly-forward', 'belly-backward', 'belly-up', 'belly-down', 'back-forward', 'back-backward', 'back-up', 'back-down',
  'head-up-forward', 'head-up-backward', 'head-up-up',
];

mkdirSync(OUT, { recursive: true });
const save = (name, items) => writeFileSync(new URL(name, OUT), `[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]\n`);
save('tory.clips.json', [...tracks, ...parts].map((c) => clipToJSON(defineClip(c))));
save('ruchy.poses.json', MISSING.map((id) => poseToJSON(baseOf(id))));
save('snake.figures.json', [...figures, ...partFigures]);
save('proba.sequences.json', sequences);
console.log(`${tracks.length} Torów, ${figures.length} Figur Snake, próba S-2 (cięcia po waypointach ${cuts.slice(1, 3).map((i) => i + 1).join(' i ')}) → ${fileURLToPath(OUT)}`);
