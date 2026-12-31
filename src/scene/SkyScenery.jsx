import { Component, Suspense, lazy, useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { clockBounds } from './clock.js';
import { END, shadeAt, worldAt } from './skok.js';
import {
  BG_FAR,
  BG_NEAR,
  SKY_ALT_KEY,
  SKY_BOTTOM,
  SKY_FAIR,
  SKY_LEVEL_KEY,
  SKY_LIGHT,
  SKY_TOP,
  TERRAIN_GRADE,
  WORLD_YAW_DEG,
  altitudeAt,
  carryLoops,
  fallAt,
  fallTable,
  leadSpeed,
  skyLevel,
  yawed,
} from './sky.js';
import { dropReflections } from './Backdrop.jsx';
import { aerialUniforms, horizonStrip } from './sky/aerial.js';
import { Clouds } from './sky/Clouds.jsx';
import { SkyDome } from './sky/SkyDome.jsx';
import { Terrain } from './sky/Terrain.jsx';

// Przez BASE_URL jak modele (`avatars.js`): front może stać pod przedrostkiem (`APP_BASE`).
const DIR = `${import.meta.env.BASE_URL}sky/podhale/`;
const DESCRIPTIONS = ['sky.json', 'terrain.json', 'clouds/field.json'].map((f) => DIR + f);
const IMAGES = ['sky.webp', 'near.webp', 'mid.webp', 'far.webp'].map((f) => DIR + f);
// Obrazy to ~2 MB — pobieranie rusza razem z kodem Nieba, nie dopiero po opisach.
useLoader.preload(THREE.TextureLoader, IMAGES);

const Plane = lazy(() => import('./Plane.jsx'));

/** Samolot się nie wczytał: ujęcia nie ma, Niebo działa dalej. */
class PlaneBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const WORLD_YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (WORLD_YAW_DEG * Math.PI) / 180);

// Typ odpowiedzi jawnie: `useLoader` dzieli jeden `FileLoader` między wywołania, a teren (Terrain.jsx)
// przestawia go na `arraybuffer` — bez tego opis wczytany po terenie przychodzi jako bufor.
const asText = (loader) => loader.setResponseType('text');

/** Nazwa karty graficznej; programowy WebGL (SwiftShader, llvmpipe) dostaje poziom `soft`. */
function rendererName(gl) {
  const ctx = gl.getContext();
  const info = ctx.getExtension('WEBGL_debug_renderer_info');
  return String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER));
}

/** Poziom jakości wymuszony narzędziem (`tunnel.sky.level`), inaczej `null`. */
function forcedLevel() {
  try {
    return localStorage.getItem(SKY_LEVEL_KEY);
  } catch {
    return null;
  }
}

/** Wysokość startu z `tunnel.sky.alt` (narzędzie zrzutów) jako metry już przebyte od `SKY_TOP`. */
function startOffset() {
  try {
    const alt = Number(localStorage.getItem(SKY_ALT_KEY));
    return alt ? SKY_TOP - Math.min(SKY_TOP, Math.max(SKY_BOTTOM, alt)) : 0;
  } catch {
    return 0;
  }
}

/**
 * Sceneria „Niebo” (spec 2026-10-10): prawdziwy teren Podhala i wypalone niebo, ładowane leniwie przez
 * `Scenery.jsx` — widz tunelu tego kodu ani danych nie pobiera (D13). Bez cieni (D14).
 *
 * DWA PRZEBIEGI (spec 7): tło — kopuła, teren, chmury — ma własną scenę i kamerę o tej samej
 * orientacji i polu widzenia co kamera studia, ale near 50 m / far 300 km; potem czyszczona jest sama
 * głębia i flyerzy, tory, uchwyty rysują się jak zawsze. Jedna kamera z near 0,1 m dawałaby na 20 km
 * ~100 m rozdzielczości głębi (migotanie grani). `useFrame` z dodatnim priorytetem przejmuje rysowanie
 * od R3F (wzorzec `Hud` z drei); eksport wideo woła `advance`, czyli tę samą pętlę subskrybentów.
 *
 * Flyerzy i kamera studia stoją przy zerze, a kamera tła jest na wysokości lotu. Wysokość to FUNKCJA
 * CZASU PLAYERA (D8), nie suma delt klatek: pauza stoi, przewijanie cofa, eksport daje za każdym razem
 * ten sam film. Bez Toru (czas trwania 0) — zegar ścienny, jak drgania wiatru w `Scene.jsx`.
 */
export default function SkyScenery({ flyers, player, lite, clouds = true, entry = null, onPlane }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const level = useMemo(() => skyLevel(rendererName(gl), lite, forcedLevel()), [gl, lite]);

  // Opisy jako tekst, nie `json`: `useLoader` bierze pole `scene` wyniku za scenę glTF, a terrain.json takie ma.
  const [skyText, metaText, fieldText] = useLoader(THREE.FileLoader, DESCRIPTIONS, asText);
  const sky = useMemo(() => JSON.parse(skyText), [skyText]);
  const meta = useMemo(() => JSON.parse(metaText), [metaText]);
  // Pole chmur (`cumulus.py --pack`): instancje dla Clouds.jsx i maska ich cieni dla terenu. Chmury wyłączone
  // = słoneczny dzień: z pola zostają pojedyncze chmury (`few`) z własną maską cieni.
  const all = useMemo(() => JSON.parse(fieldText), [fieldText]);
  const field = useMemo(() => (clouds ? all : { ...all, instances: all.few.instances }), [all, clouds]);
  const hdr = useLoader(RGBELoader, `${DIR}sky-env.hdr`);
  // Kolejność jak w `IMAGES`: panorama nieba, potem near / mid / far terenu.
  const maps = useLoader(THREE.TextureLoader, IMAGES);
  const skyMap = maps[0];
  // Tekstury terenu to ~150 MB pamięci GPU — po wyjściu z Nieba mają zniknąć (obrazy zostają w cache
  // `useLoader`, powrót wgrywa je ponownie bez pobierania).
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  // Obie maski od razu: przełączenie chmur nie czeka na pobranie.
  const shadowMaps = useLoader(
    THREE.TextureLoader,
    [all.shadow.file, all.few.shadow].map((f) => `${DIR}clouds/${f}`)
  );
  useEffect(() => () => shadowMaps.forEach((t) => t.dispose()), [shadowMaps]);
  // Cień leży na poziomie morza; punkt terenu na wysokości y cofa się do niego promieniem słońca.
  const shadow = useMemo(
    () => ({ map: shadowMaps[clouds ? 0 : 1], half: all.shadow.half, slope: [sky.sun[0] / sky.sun[1], sky.sun[2] / sky.sun[1]] }),
    [shadowMaps, clouds, all, sky]
  );

  const aerial = useMemo(
    () => aerialUniforms(horizonStrip(skyMap.image), meta.haze_m * (clouds ? 1 : SKY_FAIR.haze)),
    [skyMap, meta, clouds]
  );
  useEffect(() => () => aerial.uAerialStrip.value.dispose(), [aerial]);

  /*
   * Światło awatara (spec 5): słońce jako jedno światło kierunkowe, niebo jako mapa otoczenia (PMREM
   * z `sky-env.hdr`, bez tarczy słońca). Wartości z wypału są w jednostkach sceny Blendera — ekspozycja
   * filmu (−4,8 EV) sprowadza je do zakresu, w którym pracuje tone mapping aplikacji.
   */
  const exposure = 2 ** sky.exposureEV;
  const sun = useMemo(() => {
    const peak = Math.max(...sky.sunIrradiance);
    return {
      position: yawed(sky.sun, -WORLD_YAW_DEG).map((v) => v * 10),
      color: new THREE.Color().setRGB(...sky.sunIrradiance.map((v) => v / peak)),
      intensity: peak * exposure * SKY_LIGHT.sun,
    };
  }, [sky, exposure]);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromEquirectangular(hdr);
    const env = target.texture;
    pmrem.dispose();
    scene.environment = env;
    scene.environmentIntensity = exposure * SKY_LIGHT.env;
    scene.environmentRotation.set(0, (-WORLD_YAW_DEG * Math.PI) / 180, 0);
    return () => {
      dropReflections(scene, env);
      target.dispose();
    };
  }, [gl, scene, hdr, exposure]);

  const sunLight = useRef();
  const bayLight = useRef();
  const bgScene = useMemo(() => new THREE.Scene(), []);
  const bgCamera = useMemo(() => new THREE.PerspectiveCamera(50, 1, BG_NEAR, BG_FAR), []);

  const { start, duration } = clockBounds(flyers);
  const lead = flyers[0];
  // ponytail: tablica liczy się przy każdej zmianie `flyers` (App nie memoizuje `sceneFlyers`) —
  // ~600 próbek na minutę Toru, poniżej milisekundy; klucz po clip/pose/dt, gdyby zaczęło ważyć.
  const table = useMemo(
    () => (lead && duration > 0 ? fallTable(leadSpeed(lead), start, start + duration) : null),
    [lead, start, duration]
  );
  const idle = useMemo(() => (lead ? leadSpeed(lead)(start) : 0), [lead, start]);
  const lap = useRef({ base: 0, prevT: start });
  const offset = useMemo(() => startOffset(), []);
  // Zegar ścienny liczony od wejścia w Niebo — statyczna Pozycja zaczyna skok na górze, nie „gdzieś”.
  const since = useRef(null);

  useFrame(({ camera, clock }) => {
    const jumping = entry && entry.T < END ? entry : null;
    let metres;
    if (table) {
      const t = player.time.current;
      const { playing, loop } = player.flags.current;
      const l = lap.current;
      l.base = carryLoops(l.base, l.prevT, t, {
        duration,
        total: table.d[table.d.length - 1],
        looping: playing && loop,
        exporting: player.exporting.current,
      });
      l.prevT = t;
      metres = l.base + fallAt(table, t);
    } else {
      since.current = jumping ? clock.elapsedTime : since.current ?? clock.elapsedTime;
      metres = Math.max(0, clock.elapsedTime - since.current) * idle;
    }
    const { alt, fade } = altitudeAt(offset + metres);
    aerial.uAerialFade.value = fade;
    // Wejście z samolotu: świat jest wyżej i dalej o to, co Skydiver dopiero przeleci, a samolot rzuca na niego cień.
    const world = jumping ? worldAt(jumping.T, jumping.tables) : null;
    const shade = jumping ? shadeAt(jumping.T, jumping.tables) : null;
    sunLight.current.intensity = sun.intensity * (shade ? shade.sun : 1);
    bayLight.current.intensity = shade ? shade.ground : 0;
    scene.environmentIntensity = exposure * SKY_LIGHT.env * (shade ? shade.sky : 1);

    // Kamera tła = kamera studia obrócona do układu świata i podniesiona na wysokość lotu.
    bgCamera.position.copy(camera.position);
    if (world) {
      bgCamera.position.x += world.x;
      bgCamera.position.z += world.z;
    }
    bgCamera.position.applyQuaternion(WORLD_YAW);
    bgCamera.position.y += alt + (world ? world.above : 0);
    bgCamera.quaternion.copy(camera.quaternion).premultiply(WORLD_YAW);
    bgCamera.fov = camera.fov;
    bgCamera.aspect = camera.aspect;
    // Kadr Laboratorium (`LabFrame`); w playerze widza zoom 1 i bez przesunięcia.
    bgCamera.zoom = camera.zoom;
    bgCamera.view = camera.view;
    bgCamera.updateProjectionMatrix();

    const autoClear = gl.autoClear;
    gl.autoClear = true;
    gl.render(bgScene, bgCamera);
    gl.autoClear = false;
    gl.clearDepth();
    scene.background = null; // tło flyera zamalowałoby niebo i góry z pierwszego przebiegu
    gl.render(scene, camera);
    gl.autoClear = autoClear;
  }, 1);

  return (
    <>
      <directionalLight ref={sunLight} position={sun.position} color={sun.color} intensity={sun.intensity} />
      {/* Jasny otwór bramy, od tyłu i z dołu. Stoi zawsze (moc 0 poza ujęciem): zmiana liczby świateł przebudowuje shadery. */}
      <directionalLight ref={bayLight} position={[1.4, -6, 7.9]} color="#e8ebdc" intensity={0} />
      {entry && (
        <PlaneBoundary key={entry.id} onFail={() => onPlane?.(entry.id, false)}>
          <Suspense fallback={null}>
            <Plane entry={entry} sky={sky} skyMap={skyMap} exposure={exposure} onReady={onPlane} />
          </Suspense>
        </PlaneBoundary>
      )}
      {createPortal(
        <>
          <SkyDome map={skyMap} sun={sky.sun} aerial={aerial} />
          <Terrain
            dir={DIR}
            meta={meta}
            level={level}
            textures={maps}
            grade={clouds ? TERRAIN_GRADE : SKY_FAIR}
            shadow={shadow}
            aerial={aerial}
          />
          <Clouds dir={DIR} field={field} level={level} aerial={aerial} />
        </>,
        bgScene
      )}
    </>
  );
}
