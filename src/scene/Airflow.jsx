import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { sampleClip } from '../anim/clip.js';
import { windIdle } from './windIdle.js';
import { bodyOf, createSmoke, hash, HIGH, INNER } from './airflow.js';
import { CHAMBER } from './dimensions.js';

/**
 * Wygląd warstwy „Strugi”, wzorem dymu w tunelach aerodynamicznych: cienkie, równe nitki, które odginają się dopiero przy
 * ciele. W całym tunelu ledwo widoczne, przy ciele wyraźniejsze i ciemnoniebieskie tam, gdzie ciało je odgina.
 */
const LOOK = {
  speed: 4, trail: 96, period: 72, spacing: 0.085, width: 0.0065, opacity: 0.7, swirl: 0.005, low: '#dbe8f4', high: '#14349c',
  calm: 0.055, calmWidth: 0.006, calmGap: 0.26,
};
const LITE = { ...LOOK, spacing: 0.11 }; // telefon: ok. 40% mniej liczonych strug

const BUDGET = 8; // ms liczenia dymu na klatkę, wspólne dla wszystkich flyerów

// Pas, w którym smugi liczone wokół ciała przechodzą w proste smugi reszty tunelu.
const EDGE = `${(INNER - 0.4).toFixed(2)}, ${INNER.toFixed(2)}`;

const vertexShader = /* glsl */ `
  attribute vec3 along; attribute vec4 info; // info: bok, krycie, zakręt, ślad
  uniform float width, time, swirl, calm;
  varying float vSide, vAlpha, vBend;
  void main() {
    vec3 p = position;
    // Za ciałem powietrze się burzy: wychylenie rośnie z wysokością, a struga, która ciała nie spotkała, leci prosto.
    float wake = swirl * info.w * smoothstep(0.05, 0.9, p.y);
    p.x += wake * (sin(p.y * 9.0 - time * 7.0 + p.z * 11.0) + 0.5 * sin(p.y * 17.0 - time * 11.0 + p.x * 7.0));
    p.z += wake * (cos(p.y * 8.0 - time * 6.0 + p.x * 12.0) + 0.5 * sin(p.y * 15.0 - time * 12.0 + p.z * 8.0));
    vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
    float inside = smoothstep(0.0, 0.25, world.y) * (1.0 - smoothstep(${(CHAMBER.radius - 0.12).toFixed(3)}, ${(CHAMBER.radius - 0.03).toFixed(3)}, length(world.xz)));
    float strong = smoothstep(0.05, 0.5, info.w) * (1.0 - smoothstep(0.2, 1.3, p.y));
    float rim = 1.0 - smoothstep(${EDGE}, length(p.xz));
    vAlpha = info.y * max(calm * rim, strong) * inside * (1.0 - smoothstep(${(HIGH - 0.8).toFixed(2)}, ${HIGH.toFixed(2)}, p.y));
    vSide = info.x; vBend = info.z;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vec3 dir = (modelViewMatrix * vec4(along, 0.0)).xyz;
    vec3 side = cross(dir, view.xyz);
    view.xyz += normalize(side + vec3(1e-6)) * width * info.x;
    gl_Position = projectionMatrix * view;
  }`;
const fragmentShader = /* glsl */ `
  uniform vec3 low, high; uniform float opacity;
  varying float vSide, vAlpha, vBend;
  void main() {
    float edge = 1.0 - vSide * vSide;
    gl_FragColor = vec4(mix(low, high, smoothstep(0.04, 0.5, vBend)), edge * vAlpha * opacity);
    #include <colorspace_fragment>
  }`;

export function Airflow({ flyer, seed, wind, clock, place, exporting, share, lite }) {
  const look = lite ? LITE : LOOK;
  const { clip, pose, poseOf, dt = 0 } = flyer;
  const { nawiew, turbulencja } = wind;

  // `poseOf` jest nowe przy każdym renderze studia, a dym ma się liczyć od nowa tylko wtedy, gdy zmienia się ciało albo lot.
  const body = JSON.stringify([clip, pose, clip.waypoints.map((_, i) => poseOf?.(clip, i))]);
  const air = useMemo(() => {
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const rad = THREE.MathUtils.degToRad;
    // Ta sama próbka i te same drgania co we `Flyer.jsx`, tylko dla dowolnej chwili.
    return createSmoke((t) => {
      const s = sampleClip(clip, t - dt, pose, { poseOf });
      const { pose: moved } = windIdle(s.pose, t, { nawiew, turbulencja }, seed);
      const a = moved.body, b = s.pose.body;
      return bodyOf(moved, s.orientation.clone().multiply(q.setFromEuler(e.set(rad(a.pitch - b.pitch), rad(a.yaw - b.yaw), rad(a.roll - b.roll)))));
    }, look);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, dt, nawiew, turbulencja, seed, look]);

  const mesh = useMemo(() => {
    const points = air.capacity * (Math.ceil(look.trail / 3) + 1);
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['along', 3], ['info', 4]]) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(points * 2 * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(air.capacity * Math.ceil(look.trail / 3) * 6), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          width: { value: look.width }, opacity: { value: look.opacity }, swirl: { value: look.swirl }, calm: { value: look.calm }, time: { value: 0 },
          low: { value: new THREE.Color(look.low) }, high: { value: new THREE.Color(look.high) },
        },
      })
    );
    m.frustumCulled = false;
    m.raycast = () => {};
    m.renderOrder = 2;
    return m;
  }, [air, look]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); }, [mesh]);

  useFrame((state) => {
    const t = clock ? clock.current : state.clock.elapsedTime;
    const { position, along, info } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const P = position.array, A = along.array, I = info.array, X = index.array;
    let v = 0, n = 0;
    air.smoke(t, (pts, from, to) => {
      // Co trzeci krok (10 cm) wystarcza na gładki łuk; czoło smugi zawsze.
      for (let k = from; ; k = Math.min(to, k + 3)) {
        const p = pts[k], a = pts[Math.max(from, k - 1)], b = pts[Math.min(to, k + 1)];
        const u = to > from ? (k - from) / (to - from) : 0;
        const alpha = Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.02)) ** 0.8; // ogon i czoło gasną
        for (let s = -1; s < 2; s += 2, v++) {
          const i = v * 3, j = v * 4;
          P[i] = p[0]; P[i + 1] = p[1]; P[i + 2] = p[2];
          A[i] = b[0] - a[0]; A[i + 1] = b[1] - a[1]; A[i + 2] = b[2] - a[2];
          I[j] = s; I[j + 1] = alpha; I[j + 2] = p[3]; I[j + 3] = p[4];
        }
        if (k > from) { X[n++] = v - 4; X[n++] = v - 3; X[n++] = v - 2; X[n++] = v - 3; X[n++] = v - 1; X[n++] = v - 2; }
        if (k === to) break;
      }
    }, exporting?.current ? Infinity : BUDGET / share);
    for (const [attribute, size] of [[position, v * 3], [along, v * 3], [info, v * 4], [index, n]]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, size);
      attribute.needsUpdate = true;
    }
    mesh.geometry.setDrawRange(0, n);
    mesh.material.uniforms.time.value = t;
  });
  useEffect(() => {
    // Tuż przed rysowaniem flyer ma już miejsce z tej klatki, niezależnie od kolejności `useFrame`.
    mesh.onBeforeRender = () => { mesh.position.copy(place); mesh.updateMatrixWorld(); };
  }, [mesh, place]);

  return <primitive object={mesh} />;
}

const H = CHAMBER.height;
const calmVertex = /* glsl */ `
  attribute vec3 info; // bok, miejsce na smudze 0-1, przesunięcie
  uniform float width, time, speed, len, calm; uniform vec3 places[8]; uniform int count;
  varying float vSide, vAlpha, vBend;
  void main() {
    float y = mod(info.z + time * speed, ${H.toFixed(1)} + len) - len + info.y * len;
    vec3 p = vec3(position.x, y, position.z);
    float far = 1.0;
    for (int i = 0; i < 8; i++) if (i < count) {
      float beside = smoothstep(${EDGE}, length(p.xz - places[i].xz));
      float above = smoothstep(${(HIGH - 0.8).toFixed(2)}, ${HIGH.toFixed(2)}, y - places[i].y);
      far = min(far, max(beside, above));
    }
    vAlpha = calm * far * sin(3.1416 * info.y) * smoothstep(0.0, 0.25, y) * (1.0 - smoothstep(${(H - 0.9).toFixed(1)}, ${H.toFixed(1)}, y));
    vSide = info.x; vBend = 0.0;
    vec4 view = viewMatrix * vec4(p, 1.0);
    view.xyz += normalize(cross((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, view.xyz)) * width * info.x;
    gl_Position = projectionMatrix * view;
  }`;

/** Spokojne powietrze w całym tunelu: proste, ledwo widoczne smugi liczone w shaderze. Jedno wywołanie, procesor bez pracy. */
export function CalmAir({ places, flyers, clock }) {
  const mesh = useMemo(() => {
    const look = LOOK, len = (look.trail * look.speed) / 120, gap = (look.period * look.speed) / 120;
    const R = CHAMBER.radius - 0.1, pos = [], info = [], index = [], parts = 6;
    for (let x = -R; x <= R; x += look.calmGap) for (let z = -R; z <= R; z += look.calmGap) {
      const i = pos.length, px = x + (hash(i) - 0.5) * 0.14, pz = z + (hash(i + 1) - 0.5) * 0.14, phase = hash(i + 2) * gap;
      if (Math.hypot(px, pz) > R) continue;
      for (let y = 0; y < H + len - gap / 2; y += gap) for (let k = 0; k <= parts; k++) {
        const v = pos.length / 3;
        pos.push(px, 0, pz, px, 0, pz);
        info.push(-1, k / parts, y + phase, 1, k / parts, y + phase);
        if (k < parts) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: calmVertex, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        width: { value: look.calmWidth }, opacity: { value: look.opacity }, calm: { value: look.calm }, time: { value: 0 }, speed: { value: look.speed }, len: { value: len },
        places: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, count: { value: 0 },
        low: { value: new THREE.Color(look.low) }, high: { value: new THREE.Color(look.high) },
      },
    }));
    m.frustumCulled = false;
    m.raycast = () => {};
    m.renderOrder = 2;
    return m;
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); }, [mesh]);
  useFrame((state) => {
    const u = mesh.material.uniforms;
    u.time.value = clock ? clock.current : state.clock.elapsedTime;
  });
  useEffect(() => {
    mesh.onBeforeRender = () => {
      const u = mesh.material.uniforms;
      u.count.value = flyers.length;
      flyers.slice(0, 8).forEach(({ offset }, i) => {
        const p = places.current[i];
        if (p) u.places.value[i].set(p.x + offset.x, p.y, p.z + offset.z);
      });
    };
  }, [mesh, flyers, places]);
  return <primitive object={mesh} />;
}
