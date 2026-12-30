import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Environment } from '@react-three/drei';
import { Backdrop } from './Backdrop.jsx';
import { Chamber, useNetLook } from './Chamber.jsx';
import { DEFAULT_SIDES } from './sky.js';

/**
 * Sceneria „Studio” (właściciel 2026-12-30): sama komora na postumencie w ciemnej pustce. Światło pada z sześciu stron,
 * a jego źródeł nie widać; każdą stronę ustawia osobny suwak (`SideLights`). Moc = suwak strony × suwak „Światło”.
 */
const LIGHTS = {
  front: { at: [1.6, 3, 6], color: '#FFF1E0', power: 5 },
  right: { at: [6, 2.6, -1.6], color: '#F2F5FA', power: 6 },
  back: { at: [-1.8, 3.6, -6], color: '#EAF0FA', power: 9 },
  left: { at: [-6, 2, 1.8], color: '#FFF6EC', power: 4 },
  top: { at: [0.6, 8, 0.8], color: '#FFFFFF', power: 4.5 },
  bottom: { at: [-0.5, -6, 0.5], color: '#F0F3F8', power: 3 },
};
/** Pionowe pasy, które rysują krawędzie szyby i kasku; w kadrze ich nie ma, są tylko w odbiciach. */
const STRIPS = [45, 120, 210, 285].map((deg) => (deg * Math.PI) / 180);

const FLOOR_Y = -1.2;
const DRUM_R = 3.3;

/** Tło: jaśniejszy środek kadru, ciemne rogi, szum przeciw pasom. W układzie ekranu, więc obrót kamery go nie odsłania. */
const BACKDROP = `
  uniform vec2 uScreen;
  vec3 backdrop() {
    vec2 p = (gl_FragCoord.xy - uScreen * vec2(0.5, 0.45)) / uScreen.y;
    float t = smoothstep(0.0, 0.75, length(p));
    float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    return mix(vec3(0.105, 0.107, 0.111), vec3(0.036, 0.034, 0.031), t) + n / 255.0;
  }`;
const screen = { value: new THREE.Vector2(1, 1) };
const trackScreen = (gl) => {
  // Cel renderowania (eksport, okładka) ma własny rozmiar.
  const target = gl.getRenderTarget();
  if (target) screen.value.set(target.width, target.height);
  else gl.getDrawingBufferSize(screen.value);
};

function backdropMaterial() {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uScreen: screen },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `${BACKDROP} void main() { gl_FragColor = vec4(backdrop(), 1.0); }`,
  });
}

/** Podłoga pustki: satyna, stały cień stykowy wokół postumentu, a dalej wtapia się w tło kolorem, nie przezroczystością. */
function floorMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#17181a' });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uScreen = screen;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFloor;\n${BACKDROP}`)
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight *= mix(0.12, 1.0, 0.55 * smoothstep(3.18, 3.8, length(vFloor.xz)) + 0.45 * smoothstep(3.3, 5.4, length(vFloor.xz)));
        #include <opaque_fragment>`
      )
      .replace(
        '#include <colorspace_fragment>',
        `#include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, backdrop(), smoothstep(3.6, 11.0, length(vFloor.xz)));`
      );
  };
  return m;
}

/** Profil postumentu od stopy do krawędzi przy siatce: cofnięta stopa, bęben, sfazowana krawędź, pokład. */
const v = (r, y) => new THREE.Vector2(r, y);
const DRUM = [v(3.2, FLOOR_Y), v(3.2, -1.1), v(DRUM_R, -1.1), v(DRUM_R, -1.09), v(DRUM_R, -0.06)];
const EDGE = [v(DRUM_R, -0.06), v(DRUM_R - 0.012, -0.03), v(DRUM_R - 0.04, -0.02)];
const DECK = [v(DRUM_R - 0.04, -0.02), v(2.5, -0.012)];

/** Zwężka pod siatką i pierścień: te same bryły co w hali, ale ciemne — światło z góry robiło z nich jasną misę za flyerem. */
const NET_COLORS = {
  ściana: { glow: '#2a2c2f' },
  płyta: { glow: '#1c1d1f' },
  'stal ciemna': { glow: '#2a2c2f' },
  linka: { color: '#85878a', roughness: 0.45, thin: true },
};

export const StudioScenery = memo(function StudioScenery({ showShell, showCompetition, light = 1, sides = DEFAULT_SIDES }) {
  const { backdrop, floor } = useMemo(() => ({ backdrop: backdropMaterial(), floor: floorMaterial() }), []);
  useEffect(() => () => (backdrop.dispose(), floor.dispose()), [backdrop, floor]);
  const mean = Object.values(sides).reduce((a, b) => a + b, 0) / 6;
  const start = Object.values(DEFAULT_SIDES).reduce((a, b) => a + b, 0) / 6;
  // Odbicia i wnętrze zwężki gasną razem ze światłami: wszystkie suwaki na zero to naprawdę ciemno.
  const ambient = light * Math.min(2, mean / start);
  useNetLook(NET_COLORS, ambient);

  return (
    <>
      <Backdrop color="#0a0908" />
      <mesh material={backdrop} renderOrder={-10} frustumCulled={false} onBeforeRender={trackScreen}>
        <planeGeometry args={[2, 2]} />
      </mesh>

      {/* Moc 0 zamiast odmontowania: inna liczba świateł przebudowuje wszystkie shadery. Cień tylko z góry. */}
      {Object.entries(LIGHTS).map(([key, { at, color, power }]) => (
        <directionalLight
          key={key}
          position={at}
          color={color}
          intensity={power * sides[key] * light}
          castShadow={key === 'top'}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={1}
          shadow-camera-far={14}
          shadow-camera-left={-3}
          shadow-camera-right={3}
          shadow-camera-top={3}
          shadow-camera-bottom={-3}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />
      ))}

      <Chamber showShell={showShell} showCompetition={showCompetition} look="studio" light={ambient} />

      <mesh>
        <latheGeometry args={[DRUM, 120]} />
        <meshStandardMaterial color="#303134" roughness={0.5} metalness={0.1} />
      </mesh>
      <mesh>
        <latheGeometry args={[EDGE, 120]} />
        <meshStandardMaterial color="#8b8e92" roughness={0.36} metalness={0.8} />
      </mesh>
      <mesh>
        <latheGeometry args={[DECK, 120]} />
        <meshLambertMaterial color="#1d1e20" side={THREE.DoubleSide} />
      </mesh>
      <PlinthSeams />
      <mesh rotation-x={-Math.PI / 2} position-y={FLOOR_Y} material={floor}>
        <ringGeometry args={[3.15, 40, 96, 1]} />
      </mesh>

      <StudioEnv intensity={ambient} />
    </>
  );
});

/** 24 łączenia blach na bębnie, w osi słupków szyby. */
const PlinthSeams = memo(function PlinthSeams() {
  const seams = useMemo(() => {
    const g = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 1.03, 0.007), new THREE.MeshBasicMaterial({ color: '#050506' }), 24);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      m.makeRotationY(-a).setPosition(Math.cos(a) * DRUM_R, -0.575, Math.sin(a) * DRUM_R);
      g.setMatrixAt(i, m);
    }
    return g;
  }, []);
  useEffect(() => () => (seams.geometry.dispose(), seams.material.dispose()), [seams]);
  return <primitive object={seams} />;
});

const StudioEnv = memo(function StudioEnv({ intensity }) {
  return (
    <Environment frames={1} resolution={128} environmentIntensity={intensity}>
      <StudioEnvScene />
    </Environment>
  );
});

/** Osobno i bez propsów: zmiana mocy nie renderuje mapy otoczenia od nowa. */
const StudioEnvScene = memo(function StudioEnvScene() {
  return (
    <>
      <mesh>
        <sphereGeometry args={[20, 24, 12]} />
        <meshBasicMaterial color={[0.1, 0.1, 0.105]} side={THREE.BackSide} toneMapped={false} />
      </mesh>
      {STRIPS.map((a) => (
        <mesh key={a} position={[Math.cos(a) * 12, 3, Math.sin(a) * 12]} rotation-y={Math.atan2(-Math.cos(a), -Math.sin(a))}>
          <planeGeometry args={[0.9, 9]} />
          <meshBasicMaterial color={[1.7, 1.72, 1.75]} toneMapped={false} />
        </mesh>
      ))}
      <mesh position-y={14} rotation-x={Math.PI / 2}>
        <circleGeometry args={[3, 24]} />
        <meshBasicMaterial color={[0.8, 0.8, 0.8]} toneMapped={false} />
      </mesh>
    </>
  );
});
