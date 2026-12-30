import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { clipDuration } from '../anim/clip.js';
import { followsPattern, patternLine } from '../anim/reference.js';
import { arrowsOf, faceText, rowsOf } from '../anim/direction.js';
import { CHAMBER, COMPETITION, DOOR } from '../scene/dimensions.js';
import { t } from '../i18n.js';

/**
 * „Kierunek”: mały plan komory z góry przy playerze (właściciel 26.12: „żeby się pokazał przy playerze, gdzieś z boku”).
 * Biały grot pokazuje, dokąd flyer leci, a strzałka, gdzie ma klatkę: zielona do środka (inface), pomarańczowa do szyby
 * (outface). Pod spodem blado cały Tor w tych samych kolorach, a przy Snake'u z filmu biała przerywana linia wspólnego wzorca. Na dole planu stoi sędzia na Centreline.
 *
 * Ruch rysuje własna pętla z zegara playera (ref, nie stan — jak `TrackTimeline`), a wiersze lotu liczą się raz na Tor.
 */
const TINT = { in: '#5cd67c', out: '#ff9230', side: '#b9b2ac' };
const WHITE = '#fff';
const STEP = 0.05;
const TRAIL = 1.4; // sekund drogi za flyerem
const EDGE = 9; // px od szyby do brzegu planu: mieszczą się tam znaki linii
const FULL = Math.PI * 2;
const PATTERN_WAY = patternLine().waypoints.map(({ at }) => at);

// Od sędziego na Centreline w głąb komory = na planie w górę.
const [UP_X, UP_Z] = [-Math.cos(COMPETITION.centrelineAngle), -Math.sin(COMPETITION.centrelineAngle)];
/** Punkt komory na planie: metry, x w prawo, y w dół. */
const put = (x, z) => [UP_X * z - UP_Z * x, -(UP_X * x + UP_Z * z)];
const onGlass = (angle, r = CHAMBER.radius) => put(r * Math.cos(angle), r * Math.sin(angle));

/** Wiersze lotu flyera; długa Sekwencja dostaje rzadsze, żeby plan nie liczył się dłużej niż mrugnięcie. */
function flightOf(f) {
  const step = Math.max(STEP, clipDuration(f.clip) / 600);
  const rows = arrowsOf(rowsOf(f.clip, f.poseOf ?? (() => f.pose), step), step);
  return { rows, step };
}

export function DirectionPlan({ flyers, player }) {
  const canvas = useRef(null);
  const caption = useRef(null);
  const late = useDeferredValue(flyers);
  // `flyers` to nowa tablica przy każdym renderze studia, więc lot pamięta się po Torze i jego Pozycjach.
  const known = useMemo(() => new WeakMap(), []);
  const flights = late.map((f) => {
    const poses = f.clip.waypoints.map((_, i) => (f.poseOf ? f.poseOf(f.clip, i) : f.pose));
    let hit = known.get(f.clip);
    if (!hit || hit.poses.some((p, i) => p !== poses[i])) known.set(f.clip, (hit = { poses, ...flightOf(f) }));
    return { ...hit, pattern: followsPattern(f.clip), dt: f.dt ?? 0, x: f.offset?.x ?? 0, z: f.offset?.z ?? 0 };
  });
  const scene = useRef(flights);
  useEffect(() => {
    scene.current = flights;
  });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el.getContext('2d');
    let [drawn, size, id] = [null, 0, 0];
    const line = (points, color, width, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    /** Droga od wiersza `a` do `b`, kawałek na każdy kolor. */
    const way = ({ rows, x, z }, a, b, width, alpha) => {
      for (let k = a; k < b; ) {
        let end = k + 1;
        while (end < b && rows[end].face === rows[k].face) end++;
        line(rows.slice(k, end + 1).map((r) => put(r.x + x, r.z + z)), TINT[rows[k].face ?? 'side'], width, alpha);
        k = end;
      }
    };
    const draw = (now) => {
      const px = window.devicePixelRatio || 1;
      size = el.clientWidth;
      if (el.width !== Math.round(size * px)) el.width = el.height = Math.round(size * px);
      const q = (size / 2 - EDGE) / CHAMBER.radius; // pikseli na metr
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.setTransform(q * px, 0, 0, q * px, el.width / 2, el.height / 2);
      ctx.lineCap = ctx.lineJoin = 'round';

      // Komora: szyba z przerwą na drzwi, płaszczyzny sędziów i ich znaki w kolorach ze sceny.
      const [dx, dy] = onGlass(DOOR.angle);
      const door = Math.atan2(dy, dx);
      const half = Math.asin(DOOR.width / 2 / CHAMBER.radius);
      ctx.strokeStyle = '#8d8682';
      ctx.lineWidth = 1.2 / q;
      ctx.beginPath();
      ctx.arc(0, 0, CHAMBER.radius, door + half, door - half + FULL);
      ctx.stroke();
      const marks = [...COMPETITION.sidelines.map((s) => [s.angle, s.color]), [COMPETITION.centrelineAngle, COMPETITION.centrelineColor]];
      line(COMPETITION.sidelines.map((s) => onGlass(s.angle)), WHITE, 0.8 / q, 0.18);
      line(COMPETITION.centrelines.map((a) => onGlass(a)), WHITE, 0.8 / q, 0.18);
      for (const [angle, color] of marks) line([onGlass(angle, CHAMBER.radius - 3 / q), onGlass(angle, CHAMBER.radius + 5 / q)], color, 3 / q);

      if (scene.current.some((f) => f.pattern)) {
        ctx.setLineDash([4 / q, 5 / q]);
        line(PATTERN_WAY.map(({ x, z }) => put(x, z)), WHITE, 1.3 / q, 0.7);
        ctx.setLineDash([]);
      }
      for (const flight of scene.current) if (flight.rows.length > 1) way(flight, 0, flight.rows.length - 1, 1.3 / q, 0.38);
      let said = null;
      for (const flight of scene.current) {
        const { rows, step, dt, x, z } = flight;
        if (rows.length < 2) continue;
        const k = Math.min(rows.length - 1, Math.max(0, Math.round((now - dt - rows[0].t) / step)));
        const r = rows[k];
        way(flight, Math.max(0, k - Math.round(TRAIL / step)), k, 2.6 / q, 0.95);
        const at = put(r.x + x, r.z + z);
        // Strzałka klatki: krótsza, gdy klatka patrzy w siatkę albo w sufit.
        const [ax, ay] = put(Math.sin(r.arrow), Math.cos(r.arrow));
        const far = (0.35 + 0.45 * r.reach) * (r.reach > 0.25 ? 1 : 0);
        if (far) {
          const tip = [at[0] + ax * far, at[1] + ay * far];
          const color = TINT[r.face ?? 'side'];
          line([at, tip], color, 3 / q);
          const barb = (s) => [tip[0] - (ax + s * ay) * 0.2, tip[1] - (ay - s * ax) * 0.2];
          line([barb(0.8), tip, barb(-0.8)], color, 3 / q);
        }
        // Grot: dokąd leci. Kto stoi w miejscu, jest kropką.
        const [p, n] = [rows[Math.max(0, k - 2)], rows[Math.min(rows.length - 1, k + 2)]];
        const [vx, vy] = put(n.x - p.x, n.z - p.z);
        const speed = Math.hypot(vx, vy) / (n.t - p.t || 1);
        ctx.fillStyle = WHITE;
        ctx.beginPath();
        if (speed > 0.25) {
          const turn = Math.atan2(vy, vx);
          ctx.moveTo(at[0] + Math.cos(turn) * (9 / q), at[1] + Math.sin(turn) * (9 / q));
          ctx.arc(at[0], at[1], 4.6 / q, turn + 1.05, turn - 1.05 + FULL);
          ctx.closePath();
        } else ctx.arc(at[0], at[1], 4.6 / q, 0, FULL);
        ctx.fill();
        said = r;
      }
      // Podpis tylko przy jednym flyerze: przy kilku nie byłoby wiadomo, o kim mówi.
      const text = scene.current.length === 1 && said ? faceText(said) : '';
      if (caption.current.textContent !== text) caption.current.textContent = text;
      caption.current.style.color = TINT[said?.face ?? 'side'];
    };
    const tick = () => {
      const now = player.time.current;
      if (drawn?.now !== now || drawn.scene !== scene.current || el.clientWidth !== size) {
        draw(now);
        drawn = { now, scene: scene.current };
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player]);

  return (
    <figure className="dirplan" aria-label={t('Kierunek: plan komory z góry')}>
      <canvas ref={canvas} aria-hidden="true" />
      <figcaption ref={caption} />
    </figure>
  );
}
