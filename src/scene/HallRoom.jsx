import { asset } from '../asset.js';
import { memo, useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGLTF, useTexture } from '@react-three/drei';
import { Backdrop, Reflections } from './Backdrop.jsx';
import { Chamber, CLEAR_GLASS, useNetLook } from './Chamber.jsx';
import SCALES from './hala.json';
import { roofOpen, ROOMS } from './cameraRoom.js';
import { bareFloor, hideable, throughWindows, withOutline } from './occlusion.js';
import { bakedMaterial, floorLit, glossMaterial, gridMaterial } from './bakedMaterials.js';

/**
 * Scenerie „Tunel” (`lobby`) i „Zawody” (`event`), spec `2026-12-30-scenerie-tunelu-design.md`: jedna sala, dwa wypały
 * światła z Cycles (`tools/blender-hala/`). Ściany, meble i ludzie nie znają świateł sceny: kolor × mapa światła, bez
 * liczenia czegokolwiek na żywo. Światła na żywo są tylko dla flyera, metalu i siatki komory.
 */
const file = (name) => asset(`hala/${name}`);
const TILED = ['oak', 'oak-rough', 'carpet', 'tiles', 'heraklith', 'fabric'];
const lights = (hall) => ['floor', 'bare', 'ceil', 'room', 'pano'].map((part) => file(`${hall}-${part}.webp`));

/** Światło flyera dopasowane do wypału: kierunek, barwa, moc przy suwaku 100%. Cień rzuca pierwsze. */
const LIVE = {
  lobby: {
    env: 0.5,
    lights: [
      { at: [0.5, 8, 0.5], color: '#FFF6EA', power: 2.5 },
      { at: [-1, 2.4, -8], color: '#E4EEFF', power: 2.6 },
      { at: [-5.2, 3.4, 2.7], color: '#FFEBD6', power: 1.6 },
      { at: [4.5, 2.5, 5.5], color: '#FFEFD9', power: 3.4 },
    ],
  },
  event: {
    env: 0.6,
    lights: [
      { at: [-2.5, 6, 5], color: '#FFF3E7', power: 4.6 },
      { at: [-7, 3.2, 2], color: '#FFE4E0', power: 2.4 },
      { at: [7, 2.2, -2.5], color: '#CFE0FF', power: 3 },
      { at: [3, 4.5, -6], color: '#FFF3E7', power: 4 },
    ],
  },
};

/** Karty z gotowym kolorem (okna, ekrany, lampy) nie idą przez mapowanie tonów, więc suwak mnoży je ręcznie. */
const LOOK = {
  lobby: { ext: [[1, 0.98, 1.02], 'okna-dzien'], screens: 0.85, lamp: '#fdf1e4', globe: '#fff4e6', band: '#d8d4cf', gain: { floor: 1.05, ceil: 1.2, room: 1.1, tiles: 1.1 }, carpet: 2.3, neutral: 0.7 },
  event: { ext: [[1.1, 1.1, 1.1], 'okna-noc'], screens: 0.9, led: 0.75, lamp: '#fdf1e4', globe: '#e0a870', band: '#9da1a5', gain: { floor: 1.7, ceil: 0.8, room: 1.6, tiles: 3.4, crowd: 2.2 }, carpet: 1.3, neutral: 0 },
};

function useHallTextures(hall) {
  const names = useMemo(
    () => [...TILED.map((n) => file(`${n}.webp`)), ...lights(hall), file(`${hall === 'event' ? 'ekrany-zawody' : 'ekrany'}.webp`), file(`${LOOK[hall].ext[1]}.webp`), file('znak.webp')],
    [hall]
  );
  const [oak, rough, carpet, tiles, hera, fabric, floor, bare, ceil, room, pano, screens, ext, mark] = useTexture(names);
  return useMemo(() => {
    for (const t of [oak, carpet, tiles, hera, fabric, rough]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    // Siatka z glTF liczy v od góry obrazu.
    for (const t of [oak, carpet, tiles, hera, fabric, rough, floor, bare, ceil, room, screens, ext]) t.flipY = false;
    for (const t of [floor, bare, ceil, room]) {
      t.channel = 1;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    }
    for (const t of [oak, carpet, tiles, hera, fabric, floor, bare, ceil, room, pano, screens, ext, mark]) t.colorSpace = THREE.SRGBColorSpace;
    pano.wrapS = ext.wrapS = THREE.RepeatWrapping;
    mark.repeat.x = -1; // oglądany od środka walca, więc odbity
    mark.offset.x = 1;
    for (const t of [oak, rough, carpet, tiles, hera, fabric, floor, bare, ceil, room, pano, screens, ext, mark]) t.needsUpdate = true;
    return { oak, rough, carpet, tiles, hera, fabric, floor, bare, ceil, room, pano, screens, ext, mark };
  }, [oak, rough, carpet, tiles, hera, fabric, floor, bare, ceil, room, pano, screens, ext, mark]);
}

/** Materiały sali; `power` ustawia moc światła bez przebudowy. */
function useHallMaterials(hall, tex) {
  const set = useMemo(() => {
    const s = SCALES[hall];
    const look = LOOK[hall];
    const lit = (extra, map, part) => bakedMaterial({ ...extra, map, lightMap: tex[part] }, s[part] * look.gain[part]);
    const card = (map, gain, extra) => {
      const m = new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra });
      m.userData.power = (p) => m.color.set(extra?.color ?? '#ffffff').multiply(tint.setRGB(...(Array.isArray(gain) ? gain : [gain, gain, gain]))).multiplyScalar(p);
      return m;
    };
    const materials = {
      oak: glossMaterial({ map: tex.oak, lightMap: tex.floor, bare: tex.bare, rough: tex.rough, pano: tex.pano }, { scale: s.floor * look.gain.floor, envScale: s.pano, gloss: hall === 'event' ? 0.5 : 0.65, lod: [2.6, 4.6], tint: [0.92, 0.83, 0.74] }),
      carpet: bareFloor(lit({ color: new THREE.Color(1, 1, 1.03).multiplyScalar(look.carpet) }, tex.carpet, 'floor'), tex.bare),
      hera: lit({}, tex.hera, 'ceil'),
      fins: gridMaterial({ color: new THREE.Color(0.42, 0.46, 0.55), lightMap: tex.ceil, vertexColors: true }, s.ceil * look.gain.ceil, { neutral: look.neutral }),
      plenum: gridMaterial({ color: '#0c0d10', lightMap: tex.ceil }, s.ceil * look.gain.ceil, { neutral: look.neutral }),
      plain: lit({ vertexColors: true }, null, 'room'),
      roof: lit({ vertexColors: true }, null, 'room'),
      halo: haloMaterial(look.lamp),
      bezel: new THREE.MeshBasicMaterial({ color: '#0a0a0c' }),
      bandrim: lit({ vertexColors: true }, null, 'room'),
      tiles: glossMaterial({ map: tex.tiles, lightMap: tex.room, pano: tex.pano }, { scale: s.room * look.gain.tiles, envScale: s.pano, gloss: 0.8, lod: [1, 2], dark: true }),
      fabric: floorLit(lit({ vertexColors: true }, tex.fabric, 'room'), hall === 'event' ? 0.05 : 0.035),
      screens: card(tex.screens, look.screens),
      led: card(tex.screens, look.led ?? 0),
      ext: throughWindows(card(tex.ext, look.ext[0])),
      lamp: card(null, 1, { color: look.lamp }),
      globe: card(null, 1, { color: look.globe }),
      band: card(null, 1, { color: look.band, vertexColors: true }),
      mark: card(tex.mark, 1, { transparent: true, side: THREE.BackSide }),
      aglass: new THREE.MeshPhysicalMaterial({ ...CLEAR_GLASS.dark, side: THREE.FrontSide }),
      ev: bakedVertex(look.gain.crowd, tex.fabric),
      evglow: card(null, 1, { vertexColors: true }),
      crowd: bakedVertex(look.gain.crowd, tex.fabric),
      phones: card(null, 1, { vertexColors: true }),
    };
    for (const name of HIDEABLE) hideable(materials[name], name === 'plain');
    return materials;
  }, [hall, tex]);
  useEffect(() => () => Object.values(set).forEach((m) => m.dispose()), [set]);
  return set;
}

/** Zawody: światło i kolor już razem w wierzchołkach. */
function bakedVertex(gain, cloth) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Splot na ubraniach i włosach (alfa wierzchołka: 1 tkanina, 0,8 włosy, 0 skóra), rzut z trzech stron.
  m.onBeforeCompile = (shader) => {
    shader.uniforms.cloth = { value: cloth };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth; uniform sampler2D cloth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 cn = abs(normalize(cross(dFdx(vCloth), dFdy(vCloth))));
        cn /= cn.x + cn.y + cn.z;
        float weave = texture2D(cloth, vCloth.zy * 4.0).g * cn.x + texture2D(cloth, vCloth.xz * 4.0).g * cn.y + texture2D(cloth, vCloth.xy * 4.0).g * cn.z;
        diffuseColor.rgb *= mix(1.0, 0.45 + weave, vColor.a * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, 0.5 + (diffuseColor.rgb - 0.5) * 0.4, step(0.5, diffuseColor.rgb)); // twarze bez przepaleń
        diffuseColor.a = 1.0;`
      );
  };
  m.userData.power = (p) => m.color.setScalar(p * gain);
  return m;
}

/** Podmienia materiały zastępcze z pliku; nazwa siatki = klucz materiału. */
function Meshes({ url, materials, shell, above = false, skip = NONE }) {
  const { scene } = useGLTF(url);
  const parts = useMemo(() => {
    const out = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => o.isMesh && materials[o.name] && !skip.includes(o.name) && (withOutline(o.geometry), out.push(o)));
    return out;
  }, [scene, materials, skip]);
  return parts.map((o) => (
    <mesh
      key={o.name}
      geometry={o.geometry}
      material={materials[o.name]}
      position={o.position}
      scale={o.scale}
      quaternion={o.quaternion}
      visible={(shell || !TUBE.has(o.name)) && !(above && ROOF.has(o.name))}
      renderOrder={o.name === 'aglass' ? 2 : 0}
    />
  ));
}

/** Pierścień i zwężka: w sali czarna stal, jak rama; jasna płyta świeciła przy szybie mocniej niż flyer. */
const net = (glow) => ({ ściana: { glow }, płyta: { glow: '#26282b' }, 'stal ciemna': { glow }, linka: { color: '#a4a7ab', roughness: 0.5, thin: true } });
const NET = { lobby: net('#34363a'), event: net('#26282d') };
function DarkNet({ hall, light }) {
  useNetLook(NET[hall], light);
  return null;
}

const tint = new THREE.Color();
const LED_ONLY_EVENT = ['led'];
const NONE = [];
const TUBE = new Set(['band', 'bandrim']);
/** Materiały rzeczy, które mogą stanąć między kamerą a tunelem (`occlusion.js`). */
const HIDEABLE = ['plain', 'roof', 'fabric', 'bezel', 'screens', 'led', 'globe', 'aglass', 'ev', 'evglow', 'crowd', 'phones'];
const ROOF = new Set(['roof', 'fins', 'plenum', 'hera', 'lamp', 'band', 'bandrim']);

/** Poświata reflektorów: jedna chmura punktów, po jednym na głowicę (środek tarczy `lamp`), rozmiar w metrach. */
function haloMaterial(color) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: 1 }, size: { value: 1 } },
    vertexShader: `uniform float size;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(size * projectionMatrix[1][1] * 0.42 / -p.z, 2.0, 220.0);
      }`,
    fragmentShader: `uniform vec3 color; uniform float power;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(1.0 - d, 0.0), 2.4) * 0.75;
        gl_FragColor = vec4(color * a * power, a);
        #include <colorspace_fragment>
      }`,
  });
  m.userData.power = (p) => (m.uniforms.power.value = Math.min(p, 1.5));
  return m;
}

function Halos({ url, material }) {
  const { scene } = useGLTF(url);
  const geometry = useMemo(() => {
    let lamp = null;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => o.name === 'lamp' && (lamp = o));
    const p = lamp.geometry.attributes.position;
    const pts = [];
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    // Dwanaście wierzchołków na tarczę, w kolejności pliku; grupujemy po bliskości, bo pakowanie miesza indeksy.
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(lamp.matrixWorld);
      const near = pts.find((q) => q.c.clone().divideScalar(q.n).distanceTo(v) < 0.12);
      if (near) (near.c.add(v), near.n++);
      else pts.push({ c: v.clone(), n: 1 });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(({ c: s, n }) => c.copy(s).divideScalar(n).toArray()), 3));
    return g;
  }, [scene]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points
      geometry={geometry}
      material={material}
      renderOrder={3}
      onBeforeRender={(gl) => {
        const target = gl.getRenderTarget();
        material.uniforms.size.value = (target ? target.height : gl.domElement.height) / 2;
      }}
    />
  );
}

export const HallRoom = memo(function HallRoom({ hall, showShell, showCompetition, light = 1 }) {
  const tex = useHallTextures(hall);
  const materials = useHallMaterials(hall, tex);
  const live = LIVE[hall];
  // Nad sufitem dach się otwiera i sala jest makietą widzianą z góry.
  const [above, setAbove] = useState(false);
  useFrame(({ camera }) => {
    const now = roofOpen(camera.position, ROOMS[hall], above);
    if (now !== above) setAbove(now);
  });
  // Layout nie wystarczy: suwak ma działać w tej samej klatce, w której React przerysowuje światła.
  useMemo(() => Object.values(materials).forEach((m) => m.userData.power?.(light)), [materials, light]);

  return (
    <>
      <Backdrop color="#0a0908" />
      {live.lights.map(({ at, color, power }, i) => (
        <directionalLight
          key={color + i}
          position={at}
          color={color}
          intensity={power * light}
          castShadow={i === 0}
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
      <Chamber showShell={showShell} showCompetition={showCompetition} look="dark" light={light} />
      <DarkNet hall={hall} light={light} />
      <Meshes url={file('hala.glb')} materials={materials} shell={showShell} above={above} skip={hall === 'event' ? NONE : LED_ONLY_EVENT} />
      {hall === 'event' && <Meshes url={file('zawody.glb')} materials={materials} shell />}
      {!above && <Halos url={file('hala.glb')} material={materials.halo} />}
      {showShell && !above && (
        // Znak na wewnętrznej stronie tuby, naprzeciw kamery Swobodnej (kąt −15°): widać go przez szybę.
        <mesh material={materials.mark} position-y={5.55}>
          <cylinderGeometry args={[2.08, 2.08, 0.42, 24, 1, true, Math.PI / 2 + 0.26 - 0.32, 0.64]} />
        </mesh>
      )}
      <PanoramaEnv map={tex.pano} scale={SCALES[hall].pano} intensity={live.env * light} />
    </>
  );
});

/**
 * Otoczenie z panoramy wypalonej ze środka komory: szyba, metal i kask odbijają tę samą salę, w której stoją.
 * `memo` jak `Hall`: nowe dzieci to nowy render mapy otoczenia.
 */
const PanoramaEnv = memo(function PanoramaEnv({ map, scale, intensity }) {
  return (
    <Reflections resolution={512} intensity={intensity}>
      <PanoramaSphere map={map} scale={scale} />
    </Reflections>
  );
});

const PanoramaSphere = memo(function PanoramaSphere({ map, scale }) {
  const material = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: { map: { value: map }, scale: { value: scale } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform sampler2D map; uniform float scale;
        void main() {
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
          gl_FragColor = vec4(textureLod(map, uv, 0.0).rgb * scale, 1.0);
        }`,
    });
    return m;
  }, [map, scale]);
  return (
    <mesh material={material}>
      <sphereGeometry args={[50, 48, 24]} />
    </mesh>
  );
});
