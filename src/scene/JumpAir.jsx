import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { END, airDrift } from './skok.js';

/*
 * Powietrze w ujęciu skoku: gorące smugi za silnikami i strzępy chmur mijające kamerę. Jedno i drugie to kilka półprzezroczystych
 * płatów z szumem liczonym w shaderze, bez kopiowania obrazu sceny: prawdziwe załamanie światła kosztowałoby telefon całą klatkę.
 */
const NOISE = /* glsl */ `
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
}`;

// Wylot rury z `tools/blender-samolot/skyvan.py` (`engine`) w układzie samolotu: [ku dziobowi, góra, prawo].
const PIPES = [[2.26, 1.71, -2.82], [2.26, 1.71, 2.82]];
const PLUME = 5;

/** Smuga spalin: drobne jaśniejsze i ciemniejsze pasma płyną do tyłu. Dwa skrzyżowane płaty na silnik. */
export function Exhaust({ entry }) {
  const { geometry, material } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(PLUME, 1, 16, 1).translate(-PLUME / 2, 0, 0);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = vec2( -position.x / ${PLUME.toFixed(1)}, position.y * 2.0 );
          vec3 p = position;
          p.y *= mix( 0.30, 1.15, sqrt( vUv.x ) ); // rura ma 0,3 m, dalej smuga się rozlewa
          vec4 w = modelMatrix * vec4( p, 1.0 );
          w.y -= 0.25 * vUv.x; // rura patrzy trochę w dół
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vUv;
        ${NOISE}
        void main() {
          float wide = mix( 2.2, 4.0, vUv.x );
          float a = noise( vec2( vUv.x * 9.0 - uT * 26.0, vUv.y * wide ) );
          float b = noise( vec2( vUv.x * 21.0 - uT * 47.0, vUv.y * wide * 2.3 + 7.0 ) );
          float n = a * 0.65 + b * 0.35 - 0.5;
          float edge = 1.0 - smoothstep( 0.35, 1.0, abs( vUv.y ) );
          float along = smoothstep( 0.0, 0.05, vUv.x ) * pow( 1.0 - vUv.x, 1.6 );
          float heat = smoothstep( 0.04, 0.3, abs( n ) ) * 0.30;
          gl_FragColor = vec4( n > 0.0 ? vec3( 0.80, 0.84, 0.88 ) : vec3( 0.16, 0.15, 0.15 ), ( heat + 0.05 ) * edge * along );
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(() => { material.uniforms.uT.value = entry.T; });
  return PIPES.flatMap((at, i) => [0.35, 0.35 + Math.PI / 2].map((turn) => (
    <mesh key={`${i}-${turn}`} geometry={geometry} material={material} position={at} rotation-x={turn} frustumCulled={false} renderOrder={4} />
  )));
}

const BOX = [84, 64]; // m: co tyle strzęp wraca na początek drogi (wzdłuż lotu, w pionie)
/** Strzępy: [wzdłuż lotu, w pionie, w prawo, długość, wysokość]. W bok omijają skrzydła i tor Skydivera. */
const WISPS = Array.from({ length: 12 }, (_, i) => {
  const r = (k) => { const v = Math.sin((i + 1) * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
  const side = (i % 2 ? 1 : -1) * (3.5 + 20 * r(1));
  return { at: [BOX[0] * (i / 12 + 0.06 * r(2)), BOX[1] * r(3), side], size: [9 + 9 * r(4), 2.4 + 3 * r(5)], seed: r(6) * 50 };
});
const wrap = (v, size) => ((((v + size / 2) % size) + size) % size) - size / 2;
const _a = { f: 0, u: 0, x: 0, y: 0, z: 0 };
const _b = { f: 0, u: 0, x: 0, y: 0, z: 0 };
const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _along = new THREE.Vector3();
const _up = new THREE.Vector3();
const _out = new THREE.Vector3();

/** Strzępy chmur stoją w powietrzu, a mija je samolot i Skydiver: ruch jest dokładnie ruchem świata pod spodem (`airDrift`). */
export function Wisps({ entry }) {
  const mesh = useRef();
  const { geometry, material } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(WISPS.map((w) => w.seed)), 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uPower: { value: 1 }, uHips: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uPower; uniform vec3 uHips; varying vec2 vUv; varying float vSeed; varying float vSee;
        void main() {
          vUv = uv * 2.0 - 1.0; vSeed = seed;
          vec4 w = modelMatrix * instanceMatrix * vec4( position, 1.0 );
          float far = distance( w.xyz, cameraPosition );
          // Tuż przy oku zalałby cały ekran, a daleko wyglądałby jak brud na niebie.
          vSee = uPower * smoothstep( 2.5, 9.0, far ) * ( 1.0 - smoothstep( 24.0, 44.0, far ) ) * smoothstep( 1.5, 4.0, distance( w.xyz, uHips ) );
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vSeed; varying float vSee;
        ${NOISE}
        void main() {
          vec2 p = vec2( vUv.x * 2.6, vUv.y * 1.5 ) + vSeed;
          float n = noise( p ) * 0.5 + noise( p * 2.3 + 3.1 ) * 0.3 + noise( p * 5.1 + 9.7 ) * 0.2;
          float shape = 1.0 - smoothstep( 0.15, 1.0, length( vUv * vec2( 1.0, 1.1 ) ) );
          float a = smoothstep( 0.30, 0.85, n * ( 0.55 + 0.75 * shape ) ) * smoothstep( 0.0, 0.35, shape );
          if ( a * vSee < 0.004 ) discard;
          gl_FragColor = vec4( vec3( 0.90, 0.93, 0.96 ), a * vSee * 0.55 );
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => { material.uniforms.uHips.value = entry.from; }, [material, entry]);
  useFrame(({ camera }) => {
    const T = Math.min(entry.T, END);
    // Gasną, zanim kamera zwolni do zwykłego kadru: tam chmury rysuje już samo Niebo.
    material.uniforms.uPower.value = THREE.MathUtils.smoothstep(T, 0, 0.6) * (1 - THREE.MathUtils.smoothstep(T, 8.2, 9.8));
    mesh.current.visible = material.uniforms.uPower.value > 0;
    if (!mesh.current.visible) return;
    airDrift(T, entry.tables, _a);
    airDrift(T + 0.02, entry.tables, _b);
    _along.set(_b.x - _a.x, _b.y - _a.y, _b.z - _a.z).normalize(); // smuga leży wzdłuż pędu powietrza
    WISPS.forEach(({ at, size }, i) => {
      const f = wrap(at[0] + _a.f, BOX[0]);
      _pos.set(_a.fx * f + _a.px * at[2], wrap(at[1] + _a.u, BOX[1]), _a.fz * f + _a.pz * at[2]).add(entry.from);
      _out.subVectors(camera.position, _pos);
      _up.crossVectors(_out, _along).normalize();
      _out.crossVectors(_along, _up);
      _m.makeBasis(_along, _up, _out).scale(_pos.clone().set(size[0], size[1], 1)).setPosition(_pos);
      mesh.current.setMatrixAt(i, _m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  }, -1);
  return <instancedMesh ref={mesh} args={[geometry, material, WISPS.length]} frustumCulled={false} renderOrder={5} />;
}
