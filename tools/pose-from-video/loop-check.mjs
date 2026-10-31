/**
 * Closed loop on the real render (plan Task 6): a catalog pose perturbed by known angles is rendered in the
 * player (scripts/pose-shots.mjs), detect.py reads the 2D points from the PNG, fitPose fits the rig back from
 * the same catalog pose and from a neighbouring one, and the angles are compared with the truth.
 * Needs a running stack and the e2e account, like pose-shots.
 *
 *   ORIGIN=http://localhost:5185 node loop-check.mjs --poses work/catalog.json --out work/loop
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { definePose } from '../../src/poses/schema.js';
import { TUNABLE, applyOverrides, readAngle, setAngle } from '../../src/poses/tunable.js';
import { fitPose } from './fit.mjs';
import { confidenceKey } from './draft.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
// [pose, neighbour]: the neighbour is the label a person would plausibly give the same frame by mistake.
const CASES = [
  ['belly-neutral', 'belly-forward'],
  ['back-neutral', 'back-up'],
  ['sit-neutral', 'head-up-forward'],
  ['head-down-neutral', 'head-down-forward'],
];
// Known perturbation, the plan's closed-loop test on the real render: [group.angle, side, delta].
const PERTURB = [['knee.bend', 'left', -25], ['shoulder.abduct', 'right', 20]];
// Limb angles COCO points can see; the rest (wrists, spine segments, head tilt) has no keypoint of its own.
const OBSERVABLE = ['shoulder.abduct', 'shoulder.forward', 'elbow.bend', 'hip.spread', 'hip.extend', 'knee.bend'];

const control = (key) => TUNABLE.find((c) => c.group && `${c.group}.${c.angle}` === key);
const median = (v) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};

function perturb(base) {
  let over = {};
  const truth = [];
  for (const [key, side, delta] of PERTURB) {
    const c = control(key);
    const now = readAngle(base, c, side);
    // Stay inside the slider: flip the direction when the catalog value sits near the edge.
    const value = now + delta >= c.min && now + delta <= c.max ? now + delta : now - delta;
    over = setAngle(over, c, side, value);
    truth.push({ key, side, value });
  }
  return { pose: applyOverrides(base, over), truth };
}

function compare(truth, fitted, confidence) {
  const rows = [];
  for (const c of TUNABLE.filter((c) => c.group)) {
    for (const side of c.sided ? ['left', 'right'] : [null]) {
      const key = `${c.group}.${c.angle}`;
      const want = readAngle(truth, c, side);
      const got = readAngle(fitted, c, side);
      const conf = confidence?.[confidenceKey(c.group, side)];
      rows.push({ key, side, want, got, delta: got - want, conf, observable: OBSERVABLE.includes(key) });
    }
  }
  return rows;
}

const { values } = parseArgs({
  options: {
    poses: { type: 'string', default: join(HERE, 'work/catalog.json') },
    out: { type: 'string', default: join(HERE, 'work/loop') },
    views: { type: 'string', default: 'przod,bok,swobodna' },
    // Refit on renders and keypoints already in --out (after a change in fit.mjs), without the stack.
    reuse: { type: 'boolean', default: false },
  },
});
values.out = resolve(values.out); // pose-shots runs from the repo root
mkdirSync(values.out, { recursive: true });
const catalog = new Map(JSON.parse(readFileSync(values.poses, 'utf8')).map((p) => [p.id, definePose(p)]));
const report = ['# Pętla zamknięta na renderze playera', '', `Zaburzenie: ${PERTURB.map(([k, s, d]) => `${k} ${s} ${d > 0 ? '+' : ''}${d}°`).join(', ')}.`, ''];
const summary = ['| pozycja | widok | wzorzec | pewność | mediana \\|Δ\\| | maks \\|Δ\\| | zaburzone: prawda → wynik |', '|---|---|---|---|---|---|---|'];

for (const [slug, neighbour] of CASES) {
  const base = catalog.get(slug);
  const { pose: truth, truth: changed } = perturb(base);
  const override = join(values.out, `${slug}.override.json`);
  writeFileSync(override, JSON.stringify({ joints: truth.joints }));
  if (!values.reuse) {
    execFileSync('node', ['scripts/pose-shots.mjs', values.out, slug, override], {
      cwd: REPO,
      env: { ...process.env, POSE: base.name, VIEWS: values.views },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  for (const view of values.views.split(',')) {
    const png = join(values.out, `${slug}-${view}.png`);
    const kp = join(values.out, `${slug}-${view}.keypoints.json`);
    if (!values.reuse) {
      execFileSync(join(HERE, 'venv/bin/python'), [join(HERE, 'detect.py'), png, '--step', '1', '--out', kp], {
        stdio: 'ignore',
      });
    }
    const frame = JSON.parse(readFileSync(kp, 'utf8')).frames[0];
    for (const from of [slug, neighbour]) {
      const fitBase = catalog.get(from);
      const fit = frame.kps ? fitPose({ base: fitBase, keypoints: frame.kps }) : null;
      const label = `${slug} · ${view} · wzorzec ${from}`;
      if (!fit) {
        summary.push(`| ${slug} | ${view} | ${from} | — | brak osoby | | |`);
        continue;
      }
      writeFileSync(join(values.out, `${slug}-${view}-${from}.fit.json`), JSON.stringify({ ...fit, frame }));
      const rows = compare(truth, applyOverrides(fitBase, fit.tune), fit.confidence);
      const sure = rows.filter((r) => r.observable && (r.conf ?? 0) >= 0.5).map((r) => Math.abs(r.delta));
      const hit = changed
        .map(({ key, side }) => rows.find((r) => r.key === key && r.side === side))
        .map((r) => `${r.key} ${r.side} ${r.want.toFixed(0)} → ${r.got.toFixed(0)}`)
        .join('; ');
      summary.push(
        `| ${slug} | ${view} | ${from} | ${frame.score.toFixed(2)} | ${median(sure).toFixed(0)}° | ` +
          `${Math.max(...sure).toFixed(0)}° | ${hit} |`
      );
      report.push(`## ${label}`, '', `residual ${fit.residualPx.toFixed(1)} px, lustro: ${fit.mirrored}`, '');
      report.push('| kąt | strona | prawda | wynik | Δ | pewność |', '|---|---|---|---|---|---|');
      for (const r of rows.filter((r) => r.observable || Math.abs(r.delta) >= 5)) {
        report.push(`| ${r.key} | ${r.side ?? ''} | ${r.want.toFixed(0)} | ${r.got.toFixed(0)} | ${r.delta.toFixed(0)} | ${r.conf?.toFixed(2) ?? ''} |`);
      }
      report.push('');
    }
  }
  console.log(summary.at(-1));
}

const md = [...report.slice(0, 4), '## Podsumowanie (stawy widoczne w COCO, pewność ≥ 0,5)', '', ...summary, '', ...report.slice(4)];
writeFileSync(join(values.out, 'loop-check.md'), md.join('\n'));
console.log(`\n${summary.join('\n')}\n\n${join(values.out, 'loop-check.md')}`);
