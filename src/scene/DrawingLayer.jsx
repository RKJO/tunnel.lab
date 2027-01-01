import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { NODE_BONES, boneOf } from './retarget.js';
import { HOLD } from './clock.js';
import { MAX_PEN_POINTS, PARTS, across, baseOf, cameraShot, drawingAt, handlesOf, moveHandle, pointsOf, shotFor, snapDeg, toLocal, toWorld, turnedAway } from './drawing.js';

/**
 * Rysunki na lotnej klatce: maluje je na osobnym płótnie nad sceną (`ink`) i zbiera gesty.
 *
 * Gesty łapie w fazie przechwytywania na `.scene-wrap`, zanim zobaczą je orbita i uchwyty. Rysuje jeden palec, rysik
 * albo lewy przycisk; wszystko inne (dwa palce, prawy przycisk, kółko, a po pierwszym dotknięciu rysika także palec)
 * idzie dalej do `OrbitControls`. `draw` = stan z `useDrawing`.
 */
const STROKE = 5;
const DARK = '#0a0908c0';
const FONT = '600 14px "DM Sans", system-ui, sans-serif';
const BODY = 2.3; // metry: flyer z zapasem na strzałki w kadrze po podjeździe
const TAP = 7; // px: krótszy ruch to dotknięcie, nie kreska
const AWAY = 12; // stopni: dalej pisak blednie i pojawia się „Wróć do ujęcia”

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Odległość punktu ekranu od odcinka i miejsce na nim (0–1). */
function toSegment(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return [dist(p, [a[0] + dx * k, a[1] + dy * k]), k];
}

function line(g, pts, color, width) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

export function DrawingLayer({ draw, ink, flyers, bones, sample, player }) {
  const three = useThree();
  const { camera, gl, size, controls } = three;
  const ray = useRef(new THREE.Raycaster());
  const plane = useRef(new THREE.Plane());
  // Rysunki w trakcie gestu (`list`) i sam gest; do stanu Reacta idą dopiero po puszczeniu.
  const work = useRef(null);
  const told = useRef({});
  // Zdarzenia i klatki czytają najnowsze propsy bez podpinania słuchaczy od nowa.
  const now = useRef(null);
  useEffect(() => {
    now.current = { draw, flyers, bones, sample, player, size, camera };
  });

  const px = (v) => {
    const p = v.clone().project(camera);
    return [((p.x + 1) / 2) * now.current.size.width, ((1 - p.y) / 2) * now.current.size.height];
  };
  const pxOf = (v, metres) => dist(px(v), px(v.clone().addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), metres)));
  const frameOf = (i) => {
    const { bones: all, sample: at, flyers: list } = now.current;
    if (!all[i] || !list[i]) return null;
    return { q: at(i).orientation, at: (node) => boneOf(all[i], NODE_BONES[node])?.getWorldPosition(new THREE.Vector3()) ?? null };
  };
  const base = (item) => baseOf(item, item.part ? frameOf(item.flyer) : null);
  /** Punkt ekranu na płaszczyźnie równoległej do ekranu, przechodzącej przez `through`. */
  const onPlane = (p, through) => {
    const { width, height } = now.current.size;
    ray.current.setFromCamera(new THREE.Vector2((p[0] / width) * 2 - 1, 1 - (p[1] / height) * 2), camera);
    plane.current.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), through);
    return ray.current.ray.intersectPlane(plane.current, new THREE.Vector3()) ?? through.clone();
  };
  /** Część ciała pod palcem: najbliższa w pikselach, a przy podobnych ta bliżej kamery. */
  const pick = (p) => {
    let best = null;
    now.current.flyers.forEach((_, flyer) => {
      const frame = frameOf(flyer);
      if (!frame) return;
      for (const [part, def] of Object.entries(PARTS)) {
        const [from, to] = [frame.at(def.from), frame.at(def.to)];
        if (!from || !to) continue;
        const [d, k] = toSegment(p, px(from), px(to));
        const at = from.clone().lerp(to, k);
        const off = d / Math.max(pxOf(at, def.r), 16);
        const score = off + at.distanceTo(camera.position) * 0.25;
        if (off < 1.25 && (!best || score < best.score)) best = { flyer, part, k: Math.round(k * 1e3) / 1e3, at, score };
      }
    });
    return best;
  };

  const shown = () => {
    const { draw: d } = now.current;
    return drawingAt(work.current?.list ?? d.drawings, d.moment());
  };

  /* ---------- gesty ---------- */
  useEffect(() => {
    if (!draw.on) return undefined;
    const canvas = gl.domElement;
    const wrap = canvas.closest('.scene-wrap');
    const fingers = new Map();
    let gesture = null;
    let passing = false;
    let quiet = false; // klik po narysowaniu kreski nie ma wybrać flyera
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const swallow = (e) => {
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    };

    const begin = (p) => {
      const { draw: d } = now.current;
      const list = structuredClone(d.drawings);
      const here = drawingAt(list, d.moment());
      const item = here?.items[d.sel];
      const b = item && base(item);
      const grip = b && handlesOf(item, b).find(([, v]) => dist(px(v), p) < 26);
      work.current = { from: p, list, sel: d.sel, here, ...(grip ? { grip: grip[0], item, base: b } : { hit: pick(p) }) };
    };
    /** Kończyna toczy się pod palcem: ruch w poprzek jej osi to kąt. */
    const roll = (w, p) => {
      const { o, axis } = w.base;
      const ahead = axis.clone().cross(camera.position.clone().sub(o).normalize());
      const [c, q] = [px(o), px(o.clone().addScaledVector(ahead, 0.1))];
      const way = [q[0] - c[0], q[1] - c[1]];
      const n = Math.hypot(...way);
      const along = n > 3 ? ((p[0] - w.from[0]) * way[0] + (p[1] - w.from[1]) * way[1]) / n : p[0] - w.from[0];
      return THREE.MathUtils.radToDeg(along / Math.max(pxOf(o, PARTS[w.item.part].r), 34)) * 1.2;
    };
    const startItem = (w) => {
      const { draw: d } = now.current;
      const { hit } = w;
      if (d.tool === 'turn' && !hit) return;
      const at = hit?.at ?? new THREE.Vector3(...Object.values(now.current.sample(0).at));
      const place = { flyer: hit?.flyer ?? 0, part: hit?.part ?? null, k: hit?.k ?? 0, color: d.color, label: '' };
      w.base = base(place);
      if (!w.base) return;
      w.depth = at;
      const first = toLocal(w.base, d.tool === 'pen' || !hit ? onPlane(w.from, at) : at);
      w.item =
        d.tool === 'arrow' ? { type: 'arrow', ...place, a: first, m: first, b: first }
        : d.tool === 'pen' ? { type: 'pen', ...place, pts: [first] }
        : turnItem(place, w.base);
      if (!w.here) {
        w.here = { t: Math.round(d.moment() * 100) / 100, camera: cameraShot(camera, controls), items: [] };
        w.list = [...w.list, w.here].sort((a, b) => a.t - b.t);
      }
      w.here.items.push(w.item);
      w.sel = w.here.items.length - 1;
    };
    const turnItem = (place, b, deg = 15) => ({
      type: 'turn', ...place, deg,
      u: toLocal({ o: new THREE.Vector3(), q: b.q }, across(camera.position.clone().sub(b.o), b.axis)),
    });
    const put = (w, item) => {
      w.here.items[w.sel] = item;
      w.item = item;
    };
    const move = (p) => {
      const w = work.current;
      if (!w) return;
      if (w.grip === 'end') {
        const c = px(w.base.o);
        const angle = (q) => Math.atan2(q[1] - c[1], q[0] - c[0]);
        const by = THREE.MathUtils.radToDeg(angle(p) - angle(w.from));
        const facing = Math.sign(w.base.axis.dot(camera.position.clone().sub(w.base.o))) || 1;
        w.deg ??= w.item.deg;
        put(w, { ...w.item, deg: snapDeg(w.deg - (((by + 540) % 360) - 180) * facing) });
      } else if (w.grip) put(w, moveHandle(w.item, w.grip, w.base, onPlane(p, toWorld(w.base, w.item[w.grip]))));
      else {
        if (!w.item) {
          if (dist(p, w.from) < TAP) return;
          startItem(w);
          if (!w.item) return;
        }
        if (w.item.type === 'turn') put(w, { ...w.item, deg: snapDeg(roll(w, p)) });
        else {
          const at = onPlane(p, w.depth);
          if (w.item.type === 'arrow') put(w, { ...w.item, b: toLocal(w.base, at), m: toLocal(w.base, toWorld(w.base, w.item.a).lerp(at, 0.5)) });
          else {
            const last = toWorld(w.base, w.item.pts.at(-1));
            // Lekkie wygładzenie drżenia ręki; punkty co 3 px, żeby linia nie ważyła setek kilobajtów.
            if (dist(px(last), p) > 3 && w.item.pts.length < MAX_PEN_POINTS) w.item.pts.push(toLocal(w.base, last.lerp(at, 0.65)));
          }
        }
      }
      w.dirty = true;
    };
    const end = () => {
      const w = work.current;
      work.current = null;
      const { draw: d } = now.current;
      if (!w) return;
      if (w.dirty) {
        if (w.item.type === 'pen' && w.item.pts.length < 2) w.item.pts.push(w.item.pts[0]);
        d.commit(w.list, w.sel);
        return;
      }
      if (w.grip) return;
      let best = 20;
      let sel = null;
      w.here?.items.forEach((item, i) => {
        const b = base(item);
        const pts = b ? pointsOf(item, b).map(px) : [];
        for (let n = 1; n < pts.length; n++) {
          const [far] = toSegment(w.from, pts[n - 1], pts[n]);
          if (far < best) [best, sel] = [far, i];
        }
      });
      // Dotknięcie kończyny Obrotem od razu stawia 45°: na telefonie łatwiej poprawić, niż wykręcić od zera.
      if (sel == null && d.sel == null && d.tool === 'turn' && w.hit) {
        startItem(w);
        if (w.item) {
          put(w, { ...w.item, deg: 45 });
          d.commit(w.list, w.sel);
        }
        return;
      }
      if (sel == null && d.tool === 'turn' && !w.hit) d.say('Obrót zacznij na ręce, nodze, biodrach, tułowiu albo głowie');
      d.select(sel);
    };

    const onDown = (e) => {
      if (passing || (e.target !== canvas && !fingers.size)) return;
      const { draw: d } = now.current;
      d.touched();
      fingers.set(e.pointerId, e);
      if (e.pointerType === 'pen') d.seePen();
      const pen = e.pointerType === 'pen';
      const draws = fingers.size === 1 && (pen || (e.pointerType === 'touch' ? !d.pen : e.button === 0));
      if (draws) {
        gesture = 'draw';
        swallow(e);
        canvas.setPointerCapture?.(e.pointerId);
        now.current.player.stop();
        begin(pos(e));
        return;
      }
      if (gesture === 'draw') {
        // Drugi palec: kreska przepada, a orbita dowiaduje się o pierwszym palcu i przejmuje oba.
        work.current = null;
        const first = [...fingers.values()][0];
        passing = true;
        canvas.dispatchEvent(new PointerEvent('pointerdown', {
          pointerId: first.pointerId, pointerType: first.pointerType, clientX: first.clientX, clientY: first.clientY, button: 0, buttons: 1, isPrimary: true, bubbles: true,
        }));
        passing = false;
      }
      gesture = 'camera';
    };
    const onMove = (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, e);
      if (gesture !== 'draw') return;
      swallow(e);
      const all = e.getCoalescedEvents?.() ?? [];
      for (const one of all.length ? all : [e]) move(pos(one));
    };
    const onUp = (e) => {
      if (!fingers.delete(e.pointerId)) return;
      if (gesture === 'draw') {
        swallow(e);
        quiet = true;
        setTimeout(() => (quiet = false));
        if (e.type === 'pointercancel') work.current = null;
        else end();
      }
      if (!fingers.size) gesture = null;
    };
    const onClick = (e) => quiet && e.target === canvas && e.stopPropagation();
    const onMenu = (e) => e.preventDefault();
    const on = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['click', onClick], ['contextmenu', onMenu]];
    for (const [type, fn] of on) wrap.addEventListener(type, fn, { capture: true });
    return () => {
      for (const [type, fn] of on) wrap.removeEventListener(type, fn, { capture: true });
      work.current = null;
    };
    // Reszta idzie przez `now`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw.on, gl, controls]);

  // W rysowaniu prawy przycisk i dwa palce obracają; poza nim przesuwają, jak dotąd.
  useEffect(() => {
    if (!draw.on || !controls?.touches) return undefined;
    const { touches, mouseButtons } = controls;
    controls.touches = { ...touches, TWO: THREE.TOUCH.DOLLY_ROTATE };
    controls.mouseButtons = { ...mouseButtons, RIGHT: THREE.MOUSE.ROTATE };
    return () => Object.assign(controls, { touches, mouseButtons });
  }, [draw.on, controls]);

  // Z daleka (telefon pokazuje cały tunel) palec nie trafi w przedramię: na start kamera podjeżdża do flyera, kąt zostaje.
  useEffect(() => {
    const { flyers: list, sample: at, draw: d } = now.current;
    if (!draw.on || !controls?.target || list.length !== 1 || drawingAt(d.drawings, d.moment())) return;
    const p = at(0).at;
    const body = new THREE.Vector3(p.x + list[0].offset.x, p.y, p.z + list[0].offset.z);
    const back = camera.position.clone().sub(controls.target);
    const near = Math.max(3.2, BODY / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    if (back.length() < near * 1.25) return;
    d.goTo({ position: body.clone().add(back.setLength(near)).toArray(), target: body.toArray(), fov: camera.fov });
    // Raz na wejście w rysowanie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw.on, controls]);

  /* ---------- malowanie ---------- */
  const paint = (g, item, drawing, { grown, floor, selected, away }) => {
    const b = base(item);
    if (!b) return;
    const pts = pointsOf(item, b);
    const full = pts.map(px);
    const flat = item.type === 'pen';
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.globalAlpha = flat ? Math.max(0.1, Math.min(1, 1 - (away - AWAY + 2) / 24)) : 1;
    const seen = full.slice(0, Math.max(2, Math.ceil(full.length * grown)));
    const tip = seen.at(-1);
    let body = seen;
    if (!flat) {
      // Trzon kończy się przed grotem, inaczej wystaje spod jego czubka.
      body = seen.filter((p) => dist(p, tip) > 13);
      if (body.length < 2) body = [seen[0], [(seen[0][0] + tip[0]) / 2, (seen[0][1] + tip[1]) / 2]];
    }
    line(g, body, DARK, STROKE + 5);
    if (item.type === 'turn') {
      // Część obrotu za kończyną jest przygaszona, więc widać, w którą stronę się toczy.
      const mid = b.o.distanceTo(camera.position);
      for (let i = 1; i < body.length; i++) {
        g.globalAlpha = pts[i].distanceTo(camera.position) > mid + 0.01 ? 0.5 : 1;
        line(g, [body[i - 1], body[i]], item.color, STROKE);
      }
      g.globalAlpha = 1;
    } else line(g, body, item.color, STROKE);
    if (!flat) {
      const from = body.at(-1);
      const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
      g.beginPath();
      g.moveTo(...tip);
      for (const d of [2.62, -2.62]) g.lineTo(tip[0] + Math.cos(a + d) * 22, tip[1] + Math.sin(a + d) * 22);
      g.closePath();
      g.lineWidth = 4;
      g.strokeStyle = DARK;
      g.stroke();
      g.fillStyle = item.color;
      g.fill();
    }
    const text = [item.label, item.type === 'turn' && `${Math.abs(item.deg)}°`].filter(Boolean).join(' · ');
    if (text && grown >= 1) {
      const { width } = now.current.size;
      const [xs, ys] = [full.map((p) => p[0]), full.map((p) => p[1])];
      const below = item.type !== 'turn' && tip[1] > full[0][1];
      g.font = FONT;
      const w = g.measureText(text).width + 18;
      const x = Math.max(8, Math.min(width - w - 8, (item.type === 'turn' ? (Math.min(...xs) + Math.max(...xs)) / 2 : tip[0]) - w / 2));
      const over = Math.min(...ys) - 42;
      const y = Math.max(64, below && Math.max(...ys) + 16 < floor - 30 ? Math.max(...ys) + 16 : over);
      g.fillStyle = '#0a0908e0';
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, 27, 9);
      else g.rect(x, y, w, 27);
      g.fill();
      g.fillStyle = item.color;
      g.fillText(text, x + 9, y + 18.5);
    }
    if (selected) {
      for (const [key, v] of handlesOf(item, b)) {
        g.beginPath();
        g.arc(...px(v), key === 'm' ? 7 : 9, 0, 7);
        g.fillStyle = key === 'm' ? '#0a0908' : '#fff';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = key === 'm' ? '#fff' : item.color;
        g.stroke();
      }
    }
    g.restore();
  };

  useFrame(() => {
    const el = ink.current;
    const { draw: d, size: s, player: p } = now.current ?? {};
    if (!el || !d) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(s.width * ratio), Math.round(s.height * ratio)];
    if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
    const g = el.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, s.width, s.height);
    camera.updateMatrixWorld();

    const drawing = d.shown ? shown() : undefined;
    const flying = p.flags.current.playing && !(p.hold.current.left > 0);
    const saved = drawing && d.drawings.find((x) => x.t === drawing.t);
    const target = controls?.target;
    const shot = saved && target && shotFor(saved.camera, camera.aspect);
    const away = shot ? turnedAway(saved.camera, camera.position, target) : 0;
    const far = shot ? Math.abs(camera.position.distanceTo(target) / new THREE.Vector3(...shot.position).distanceTo(new THREE.Vector3(...shot.target)) - 1) : 0;
    const moved = Boolean(shot) && !flying && (away > AWAY || far > 0.35);

    if (drawing && !flying) {
      const held = p.hold.current.left > 0;
      if (held && told.current.held !== drawing.t && moved) d.goTo(shot);
      told.current.held = held ? drawing.t : null;
      const dock = el.parentElement.parentElement.querySelector('.drawtools')?.getBoundingClientRect();
      const floor = dock ? dock.top - el.getBoundingClientRect().top : s.height - 90;
      const grown = held ? Math.min(1, (HOLD - p.hold.current.left) / 0.7) : 1;
      const sel = work.current ? work.current.sel : d.sel;
      drawing.items.forEach((item, i) => paint(g, item, drawing, { grown, floor, away, selected: d.on && i === sel }));
    } else told.current.held = null;

    // Stan dla przycisków: która klatka jest pod zegarem i czy kamera odeszła od kadru. Tylko przy zmianie.
    const t = d.shown && saved ? saved.t : null;
    const aspect = camera.aspect;
    if (told.current.t !== t || told.current.moved !== moved || told.current.aspect !== aspect) {
      d.tell({ t, moved, aspect }, told.current.t);
      Object.assign(told.current, { t, moved, aspect });
    }
  });

  return null;
}
