const R = Math.PI / 180;
const cam = (a, r, h, look = [0, 1.4, 0], fov = 40, dy = -0.15) => ({ pos: [Math.cos(a * R) * r, h, Math.sin(a * R) * r], look: [look[0], look[1] + dy, look[2]], fov });
const top = (y = 1.4, h = 8.2) => ({ pos: [0, h, 0], up: [0, 0, -1], look: [0, y, 0.0001], fov: 40 });
const B = 'belly-neutral', K = 'back-neutral', U = 'sit-neutral', D = 'head-down-neutral';
const BLK = 'tunnel-black';
const O = (id, joints, body) => ({ id, joints, body });
const circle = (r, y, a0 = 0, a1 = 360, n = 72) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + ((a1 - a0) * i) / n) * R; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
const onC = (r, y, a) => [Math.cos(a * R) * r, y, Math.sin(a * R) * r];
const out = (a) => 90 - a; // kierunek od osi na zewnątrz dla kąta a (atan2(x,z))
const arc = (r, a0, a1, y) => circle(r, y, a0, a1, 40);
const S = (fly, c, extra = {}) => ({ shell: false, fly, cam: c, ...extra });
// HD twarzą do szyby: nogi razem, ciało wydłużone
const HDOUT = O(D, { hip: { spread: 3, extend: 6 }, knee: { bend: 8 }, shoulder: { abduct: 62 } });
const LAY = (pitch) => O('back-layout', {}, { pitch });
const PULL = O(B, { right: { shoulder: { abduct: 22, forward: -35, twist: -20 }, elbow: { bend: 60 } }, left: { shoulder: { abduct: 158, forward: 25, twist: 80 }, elbow: { bend: 70 } } });
// tylko kolano w dół (błąd) i kolano z łokciem (dobrze), prawa strona
const KNEE = O(B, { right: { hip: { extend: -38, spread: 22, rotate: 10 }, knee: { bend: 70 } } });
const SLIDE = O(B, { right: { hip: { extend: -34, spread: 22, rotate: 10 }, knee: { bend: 70 }, shoulder: { abduct: 70, forward: 45, twist: 60 }, elbow: { bend: 95 } } });

export const KADRY = {
  // 1 Cztery pozycje
  r01a: S([{ p: B, at: [0, 1.4, 0], face: 45 }], cam(75, 5.2, 2.1)),
  r01b: S([{ p: K, at: [-0.1, 1.4, 0], face: 122 }], cam(75, 6, 2.3)),
  r01c: S([{ p: U, at: [0, 1.45, 0], face: 45 }], cam(75, 5.8, 1.7, [0, 1.7, 0])),
  r01d: S([{ p: D, at: [0, 1.7, 0], face: 35 }], cam(75, 6.2, 1.8, [0, 1.85, 0])),
  // 2 Carving head down
  r02a: { fly: [{ p: HDOUT, at: onC(1.35, 2, 100), face: out(100) }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0), path: [{ pts: circle(1.35, 2) }] },
  r02b: S([{ p: HDOUT, at: onC(1.35, 2, 75), face: out(75) }], cam(62, 7, 2, [0.35, 2.05, 1.3])),
  r02c: S([{ p: HDOUT, at: onC(1.3, 1.6, 55), face: out(55) }], { pos: [0, 10.5, 0], up: [0, 0, -1], look: [0, 1, 0.0001], fov: 40 }, { path: [{ pts: circle(1.3, 1.6) }] }),
  r02d: { fly: [{ p: HDOUT, at: onC(1.35, 2, 215), face: out(215) }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0), path: [{ pts: circle(1.35, 2) }] },
  // 3 Belly przód i tył
  r03a: S([{ p: B, at: [0, 1.4, 0], face: 90 }], cam(90, 6.8, 1.6)),
  r03b: S([{ p: 'belly-forward', at: [0, 1.4, 0], face: 90 }], cam(90, 6.8, 1.6), { path: [{ pts: [[-0.95, 0.75, 0], [0.95, 0.75, 0]] }, { pts: [[0.75, 0.88, 0], [0.95, 0.75, 0], [0.75, 0.62, 0]] }] }),
  r03c: S([{ p: 'belly-backward', at: [-0.1, 1.4, 0], face: 90 }], cam(90, 6.8, 1.6), { path: [{ pts: [[-0.95, 0.75, 0], [0.95, 0.75, 0]] }, { pts: [[-0.75, 0.88, 0], [-0.95, 0.75, 0], [-0.75, 0.62, 0]] }] }),
  r03d: S([{ p: 'belly-forward', at: [-0.1, 1.4, 0], face: 45 }], cam(75, 5.6, 2.2)),
  // 4 Belly na boki
  r04a: S([{ p: KNEE, at: [0, 1.4, 0], face: 160 }], top(), { path: [{ pts: arc(1.35, 40, -70, 1.4), color: '#f5c518' }, { pts: [onC(1.52, 1.4, -56), onC(1.35, 1.4, -70), onC(1.16, 1.4, -56)], color: '#f5c518' }] }),
  r04b: S([{ p: KNEE, at: [0, 1.4, 0], face: 0 }], cam(90, 5.4, 1.5)),
  r04c: S([{ p: SLIDE, at: [0, 1.4, 0], face: 0 }], cam(90, 5.4, 1.5)),
  r04d: S([{ p: SLIDE, at: [0, 1.4, -0.2], face: 0 }], top(), { path: [{ pts: [[1, 1.4, 1.25], [-1, 1.4, 1.25]] }, { pts: [[-0.75, 1.4, 1.05], [-1, 1.4, 1.25], [-0.75, 1.4, 1.45]] }] }),
  // 5 Belly góra i dół
  r05a: S([{ p: B, at: [0, 1.5, 0], face: 90 }], cam(90, 7.4, 1.8, [0, 1.6, 0])),
  r05b: S([{ p: 'belly-up', at: [0, 2.1, 0], face: 90 }], cam(90, 7.4, 1.8, [0, 1.6, 0]), { path: [{ pts: [[-1.25, 0.9, 0], [-1.25, 2.2, 0]] }, { pts: [[-1.4, 1.98, 0], [-1.25, 2.2, 0], [-1.1, 1.98, 0]] }] }),
  r05c: S([{ p: 'belly-down', at: [0, 0.95, 0], face: 90 }], cam(90, 7.4, 1.8, [0, 1.6, 0]), { path: [{ pts: [[-1.25, 0.9, 0], [-1.25, 2.2, 0]] }, { pts: [[-1.4, 1.12, 0], [-1.25, 0.9, 0], [-1.1, 1.12, 0]] }] }),
  r05d: S([{ p: 'belly-up', at: [0, 2.05, 0], face: 90 }, { p: 'belly-down', at: [0, 0.95, 0], face: 90, av: BLK }], cam(90, 7.4, 1.8, [0, 1.6, 0])),
  // 6 Belly obroty
  r06a: S([{ p: B, at: [0, 1.4, 0], face: 160 }], top(), { path: [{ pts: arc(1.3, 100, 390, 1.4), color: '#f5c518' }, { pts: [onC(1.48, 1.4, 15), onC(1.3, 1.4, 30), onC(1.12, 1.4, 15)], color: '#f5c518' }] }),
  r06b: S([{ p: B, at: [0, 1.4, 0], face: 0, bank: 16 }], cam(90, 5.4, 1.5)),
  r06c: S([{ p: B, at: [0, 1.4, 0], face: 0, bank: -10 }], cam(90, 5.4, 1.5)),
  r06d: S([{ p: B, at: [0, 1.4, 0], face: 180 }], top()),
  // 7 Przed AFF
  r07a: { sky: true, fly: [{ p: B, at: [0, 1.4, 0], face: 35, av: 'skydiver' }], cam: cam(75, 5.4, 3.6) },
  r07b: S([{ p: B, at: [0, 1.4, 0], face: 35 }], cam(75, 5.4, 2.6)),
  r07c: S([{ p: PULL, at: [0, 1.4, 0], face: 35 }], cam(75, 5.4, 2.6)),
  r07d: { sky: true, fly: [{ p: PULL, at: [0, 1.4, 0], face: 35, av: 'skydiver' }], cam: cam(75, 5.4, 3.6) },
  // 8 Z brzucha na plecy
  r08a: S([{ p: B, at: [0, 1.4, 0], face: 90 }], cam(75, 6, 2)),
  r08b: S([{ p: B, to: K, f: 0.33, at: [0, 1.4, 0], face: 90, faceTo: 90 }], cam(75, 6, 2)),
  r08c: S([{ p: B, to: K, f: 0.62, at: [0, 1.4, 0], face: 90, faceTo: 90 }], cam(75, 6, 2)),
  r08d: S([{ p: K, at: [0, 1.4, 0], face: 90 }], cam(75, 6, 2)),
  // 9 Head up
  r09a: S([{ p: U, at: [0, 1.45, 0], face: 90 }], cam(90, 6.4, 1.7, [0, 1.7, 0])),
  r09b: S([{ p: U, at: [0, 1.45, 0], face: 15 }], cam(90, 6.2, 1.7, [0, 1.7, 0])),
  r09c: S([{ p: 'head-up-forward', at: [0.3, 1.45, 0], face: 90 }], cam(90, 6.8, 1.7, [0, 1.7, 0]), { path: [{ pts: [[-1.1, 0.45, 0], [1.1, 0.45, 0]] }, { pts: [[0.85, 0.6, 0], [1.1, 0.45, 0], [0.85, 0.3, 0]] }] }),
  r09d: S([{ p: 'head-up-backward', at: [-0.3, 1.45, 0], face: 90 }], cam(90, 6.8, 1.7, [0, 1.7, 0]), { path: [{ pts: [[-1.1, 0.45, 0], [1.1, 0.45, 0]] }, { pts: [[-0.85, 0.6, 0], [-1.1, 0.45, 0], [-0.85, 0.3, 0]] }] }),
  // 10 Snake: film i awatar (prawa połowa z Laba)
  r10a: { lines: true, light: 2.5, fly: [{ p: D, at: [0.5, 2, 0.4], face: 215 }], cam: cam(165, 9, 2.2, [0, 2, 0], 40, 0) },
  r10b: { lines: true, light: 2.5, fly: [{ p: D, at: [-0.2, 2.1, -1], face: 10 }], cam: cam(165, 9, 2.2, [0, 2, 0], 40, 0) },
  r10c: { lines: true, light: 2.5, fly: [{ p: D, at: [-0.4, 2.2, 0.9], face: 150 }], cam: cam(165, 9, 2.2, [0, 2, 0], 40, 0) },
  r10d: S([{ p: D, at: [0, 1.9, 0], face: 60 }], cam(75, 6, 1.9, [0, 1.8, 0])),
  // 11 Layout i tranzycja
  r11a: S([{ p: D, at: [0, 2, 0], face: 90 }], cam(90, 7.4, 2, [0, 2.1, 0])),
  r11b: S([{ p: LAY(-125), at: [0, 1.9, 0], face: 90 }], cam(90, 7.4, 2, [0, 2.1, 0])),
  r11c: S([{ p: LAY(0), at: [0, 1.9, 0], face: 90 }], cam(90, 7.4, 2, [0, 2.1, 0])),
  r11d: S([{ p: U, at: [0, 1.9, 0], face: 90 }], cam(90, 7.4, 2, [0, 2.1, 0])),
  // 12 Od brzucha do head down
  r12a: { fly: [{ p: B, at: [0, 1.4, 0], face: 80 }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0) },
  r12b: { fly: [{ p: K, at: [0, 1.5, 0], face: 80 }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0) },
  r12c: { fly: [{ p: U, at: [0, 1.9, 0], face: 30 }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0) },
  r12d: { fly: [{ p: D, at: [0, 2.2, 0], face: 20 }], cam: cam(105, 9.8, 2.4, [0, 2.1, 0], 40, 0) },
  // 13 Runda Dynamic 2-way
  r13a: { lines: true, light: 2.5, fly: [{ p: D, at: [0.3, 2, 1.1], face: 200 }, { p: D, at: [-0.4, 2, -1], face: 20, av: BLK }], cam: cam(165, 9.6, 2.4, [0, 2.1, 0], 40, 0) },
  r13b: { lines: true, light: 2.5, fly: [{ p: LAY(-60), at: [0, 3, 0.45], face: 200 }, { p: D, at: [0, 1.4, -0.7], face: 20, av: BLK }], cam: cam(165, 9.6, 2.4, [0, 2.1, 0], 40, 0) },
  r13c: { lines: true, light: 2.5, fly: [{ p: D, at: [0.1, 2, 1], face: 200 }, { p: U, at: [0, 2, -1], face: 20, av: BLK }], cam: cam(165, 9.6, 2.4, [0, 2.1, 0], 40, 0) },
  r13d: { lines: true, light: 2.5, fly: [{ p: D, at: onC(1.2, 2.1, 100), face: out(100) + 180 }, { p: D, at: onC(1.2, 2.1, 280), face: out(280) + 180, av: BLK }], cam: cam(75, 9.6, 2.4, [0, 2.1, 0], 40, 0) },
};
