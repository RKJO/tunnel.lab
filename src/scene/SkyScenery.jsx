import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { clockBounds } from './clock.js';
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
import { aerialUniforms, horizonStrip } from './sky/aerial.js';
import { Clouds, cloudUrls } from './sky/Clouds.jsx';
import { SkyDome } from './sky/SkyDome.jsx';
import { Terrain, asBuffer, terrainUrl } from './sky/Terrain.jsx';

// Przez BASE_URL jak modele (`avatars.js`): na produkcji studio stoi pod `/lab/`.
const DIR = `${import.meta.env.BASE_URL}sky/podhale/`;
const DESCRIPTIONS = ['sky.json', 'terrain.json', 'clouds/field.json'].map((f) => DIR + f);
const IMAGES = ['sky.webp', 'near.webp', 'mid.webp', 'far.webp'].map((f) => DIR + f);
const HDR = `${DIR}sky-env.hdr`;

// Typ odpowiedzi jawnie: `useLoader` dzieli jeden `FileLoader` między wywołania, a teren (Terrain.jsx)
// przestawia go na `arraybuffer` — bez tego opis wczytany po terenie przychodzi jako bufor.
const asText = (loader) => loader.setResponseType('text');

/*
 * Pobieranie rusza razem z kodem Nieba, nie po kolei w komponencie (dawniej wodospad: opisy → hdr → maski →
 * teren i atlasy, bo każdy `useLoader` zawiesza komponent osobno). Obrazy to ~2 MB, a opisy i hdr nie zależą
 * od niczego. Adresy zależne od opisów (maski, teren, atlasy) rusza komponent tuż po nich. Klucz cache
 * `useLoader` to `[Loader, ...adresy]`: preload musi dostać ten sam konstruktor i te same adresy w tej kolejności.
 */
useLoader.preload(THREE.FileLoader, DESCRIPTIONS, asText);
useLoader.preload(RGBELoader, HDR);
useLoader.preload(THREE.TextureLoader, IMAGES);

const WORLD_YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (WORLD_YAW_DEG * Math.PI) / 180);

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
export default function SkyScenery({ flyers, player, lite, clouds = true }) {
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
  // Zaraz po opisach znamy już wszystkie adresy: maski cieni, teren i atlasy ruszają naraz, zanim zawiesi się
  // którykolwiek kolejny `useLoader` (hdr, maski). Wszystko w jednym przebiegu renderu; powtórne wywołania
  // po wznowieniu trafiają w cache. Te same tablice i konstruktory co w `useLoader` niżej i w Terrain/Clouds.
  const shadowFiles = [all.shadow.file, all.few.shadow].map((f) => `${DIR}clouds/${f}`);
  useLoader.preload(THREE.TextureLoader, shadowFiles);
  useLoader.preload(THREE.FileLoader, terrainUrl(DIR, meta, level), asBuffer);
  useLoader.preload(THREE.TextureLoader, cloudUrls(DIR, field, level));
  const hdr = useLoader(RGBELoader, HDR);
  // Kolejność jak w `IMAGES`: panorama nieba, potem near / mid / far terenu.
  const maps = useLoader(THREE.TextureLoader, IMAGES);
  const skyMap = maps[0];
  // Ziemia oglądana pod płaskim kątem: bez anizotropii daleki plan to rozmyta maź. Na programowym
  // WebGL każda próbka kosztuje procesor, więc tam zostaje 1.
  const anisotropy = level === 'soft' ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy());
  /*
   * Konfiguracja tekstur RAZ na wczytaną teksturę, przed jej pierwszym użyciem — nie w memo materiałów.
   * `needsUpdate` podbija wersję i three.js wgrywa teksturę na GPU od nowa; materiały przeliczają się przy
   * przełączeniu chmur, więc dawniej każdy klik wgrywał ponownie ~150 MB. Klucz to same tekstury (oraz
   * `anisotropy`, stała na sesję); chmury zmieniają potem już tylko wartości uniformów.
   */
  useMemo(() => {
    const [panorama, ...ground] = maps;
    panorama.colorSpace = THREE.SRGBColorSpace;
    panorama.wrapS = THREE.RepeatWrapping;
    // Bez mipmap: `atan` skacze na ±π i mipmapa rysowałaby tam szew; panorama jest i tak powiększana.
    panorama.minFilter = THREE.LinearFilter;
    panorama.generateMipmaps = false;
    for (const t of ground) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
    }
    for (const t of maps) t.needsUpdate = true;
  }, [maps, anisotropy]);
  // Tekstury terenu to ~150 MB pamięci GPU — po wyjściu z Nieba mają zniknąć (obrazy zostają w cache
  // `useLoader`, powrót wgrywa je ponownie bez pobierania).
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  // Obie maski od razu: przełączenie chmur nie czeka na pobranie.
  const shadowMaps = useLoader(THREE.TextureLoader, shadowFiles);
  useEffect(() => () => shadowMaps.forEach((t) => t.dispose()), [shadowMaps]);
  // Cień leży na poziomie morza; punkt terenu na wysokości y cofa się do niego promieniem słońca.
  const shadow = useMemo(
    () => ({ map: shadowMaps[clouds ? 0 : 1], half: all.shadow.half, slope: [sky.sun[0] / sky.sun[1], sky.sun[2] / sky.sun[1]] }),
    [shadowMaps, clouds, all, sky]
  );

  // Pasek i uniformy mgły powstają raz na panoramę; przełącznik chmur zmienia tylko zasięg mgły (wartość).
  const aerial = useMemo(() => aerialUniforms(horizonStrip(skyMap.image), meta.haze_m), [skyMap, meta]);
  useEffect(() => () => aerial.uAerialStrip.value.dispose(), [aerial]);
  const haze = meta.haze_m * (clouds ? 1 : SKY_FAIR.haze);
  useLayoutEffect(() => {
    aerial.uAerialHaze.value = haze;
  }, [aerial, haze]);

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
    const env = pmrem.fromEquirectangular(hdr).texture;
    pmrem.dispose();
    scene.environment = env;
    scene.environmentIntensity = exposure * SKY_LIGHT.env;
    scene.environmentRotation.y = (-WORLD_YAW_DEG * Math.PI) / 180;
    return () => {
      scene.environment = null;
      scene.environmentIntensity = 1;
      scene.environmentRotation.y = 0;
      env.dispose();
    };
  }, [gl, scene, hdr, exposure]);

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
  // Znacznik `sky:frame` tylko raz — przy pierwszej klatce po zamontowaniu (nakładka `?skyperf`).
  const framed = useRef(false);

  useFrame(({ camera, clock }) => {
    if (!framed.current) {
      framed.current = true;
      performance.mark('sky:frame', {
        detail: { level, renderer: rendererName(gl), maxTexture: gl.capabilities.maxTextureSize },
      });
    }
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
      since.current ??= clock.elapsedTime;
      metres = Math.max(0, clock.elapsedTime - since.current) * idle;
    }
    const { alt, fade } = altitudeAt(offset + metres);
    aerial.uAerialFade.value = fade;

    // Kamera tła = kamera studia obrócona do układu świata i podniesiona na wysokość lotu.
    bgCamera.position.copy(camera.position).applyQuaternion(WORLD_YAW);
    bgCamera.position.y += alt;
    bgCamera.quaternion.copy(camera.quaternion).premultiply(WORLD_YAW);
    bgCamera.fov = camera.fov;
    bgCamera.aspect = camera.aspect;
    bgCamera.updateProjectionMatrix();

    const autoClear = gl.autoClear;
    gl.autoClear = true;
    gl.render(bgScene, bgCamera);
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(scene, camera);
    gl.autoClear = autoClear;
  }, 1);

  return (
    <>
      <directionalLight position={sun.position} color={sun.color} intensity={sun.intensity} />
      {createPortal(
        <>
          <SkyDome map={skyMap} aerial={aerial} />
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
