import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber';
import { clear, peek, suspend } from 'suspend-react';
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
import { CloudTextureLoader, GroundTextureLoader } from './sky/bitmaps.js';
import { Clouds, cloudUrls } from './sky/Clouds.jsx';
import { SkyDome } from './sky/SkyDome.jsx';
import { Terrain, TerrainLoader, terrainUrl } from './sky/Terrain.jsx';

// Przez BASE_URL jak modele (`avatars.js`): na produkcji studio stoi pod `/lab/`.
const DIR = `${import.meta.env.BASE_URL}sky/podhale/`;
const DESCRIPTIONS = ['sky.json', 'terrain.json', 'clouds/field.json'].map((f) => DIR + f);
// Panorama zostaje na `TextureLoader` (`<img>`): `horizonStrip` czyta z niej wiersze przez `drawImage`, a ona jest mała.
// Teren (near / mid / far) idzie przez `GroundTextureLoader` — bitmapy dekodowane poza wątkiem głównym (krok 5).
const PANORAMA = [`${DIR}sky.webp`];
const GROUND = ['near.webp', 'mid.webp', 'far.webp'].map((f) => DIR + f);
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
useLoader.preload(THREE.TextureLoader, PANORAMA);
useLoader.preload(GroundTextureLoader, GROUND);

const WORLD_YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (WORLD_YAW_DEG * Math.PI) / 180);

/** Klucz wpisu `suspend-react` z rozgrzanym środowiskiem; poziom w kluczu, bo od niego zależy lista tekstur. */
const WARM = 'sky-warm';

/**
 * Oddanie wątku do następnej klatki: między wgraniami przeglądarka rysuje Tunel i obsługuje kliknięcia.
 * W karcie w tle `requestAnimationFrame` stoi, więc wgrywanie czeka na powrót do karty (nic nie robi w tle).
 */
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Zwolnienie CPU-owych kopii tekstur terenu i atlasów chmur po wyjściu z Nieba (krok 5b planu ładowania).
 * `ImageBitmap` trzyma zdekodowane RGBA8 bez mipmap (~200 MB na `full`) do `close()`, a `useLoader` trzyma
 * te tekstury w cache całą sesję. Po wyjściu: `dispose` (GPU), `close` (pamięć) i `useLoader.clear` — ponowne
 * wejście pobiera je od nowa (cache HTTP) i dekoduje poza wątkiem. Zamknięta bitmapa nie wgra się już na GPU
 * (po utracie kontekstu three.js wgrywa `texture.image` ponownie), więc wołać tylko, gdy żadna scena Nieba
 * tych tekstur nie czyta. Bez bitmap (zapas `TextureLoader`, `<img>`) nic nie robi: pamięcią obrazów zarządza
 * przeglądarka, a cache zostaje. Wpis jeszcze się wczytujący (`peek` = undefined) zostaje, żeby ponowne wejście
 * nie pobierało go drugi raz.
 */
function releaseBitmaps(cloudFiles) {
  for (const [Loader, urls] of [
    [GroundTextureLoader, GROUND],
    [CloudTextureLoader, cloudFiles],
  ]) {
    const textures = peek([Loader, ...urls]);
    if (typeof textures?.[0]?.image?.close !== 'function') continue;
    textures.forEach((t) => {
      t.dispose();
      t.image.close();
    });
    useLoader.clear(Loader, urls);
  }
}

/**
 * Wgranie na GPU i PMREM PRZED przełączeniem na Niebo (krok 4 planu ładowania). Dawniej ~300 MB tekstur
 * wgrywało się w pierwszej klatce Nieba (`texImage2D` dekoduje obraz synchronicznie), a PMREM liczył efekt po
 * zamontowaniu: jeden blok 2–3 s. Teraz robi to `suspend` w renderze, gdy na scenie stoi jeszcze Tunel
 * (fallback `Scenery.jsx`): `initTexture` po jednej teksturze, między nimi następna klatka, na końcu PMREM.
 * Tekstury muszą być już skonfigurowane (przestrzeń barw, filtry, `premultiplyAlpha`) — zmiana pola po
 * wgraniu wymagałaby `needsUpdate` i wgrania od nowa. Zwraca mapę otoczenia; podpina ją efekt komponentu.
 *
 * Porzucenie: zawieszony komponent nigdy się nie zamontował, więc nie ma jego sprzątania, a ta funkcja
 * wgrałaby ~300 MB bez właściciela. Dlatego `holdRelease` (z `Scenery.jsx`) dostaje funkcję zwalniającą
 * wszystko, co wgrane: woła ją Scenery, gdy widz wyszedł z Nieba, zanim komponent się zamontował, a komponent
 * zeruje ją przy montowaniu (od tej chwili sprząta sam).
 */
async function warm(gl, textures, hdr, holdRelease, level, cloudFiles) {
  let env = null;
  let released = false;
  holdRelease(() => {
    released = true;
    textures.forEach((t) => t.dispose());
    env?.dispose();
    clear([WARM, level]);
    releaseBitmaps(cloudFiles);
  });
  for (const t of textures) {
    gl.initTexture(t);
    await nextFrame();
    if (released) return null;
  }
  const pmrem = new THREE.PMREMGenerator(gl);
  env = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  return env;
}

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
export default function SkyScenery({ flyers, player, lite, clouds = true, holdRelease }) {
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
  // Adresy atlasów jedną tablicą (stała tożsamość): preload, `useLoader`, `warm` i zwolnienie przy wyjściu
  // (`releaseBitmaps`) muszą trafić w ten sam wpis cache. `field` ma te same atlasy co `all` (przełącznik chmur
  // podmienia tylko instancje).
  const cloudFiles = useMemo(() => cloudUrls(DIR, all, level), [all, level]);
  useLoader.preload(THREE.TextureLoader, shadowFiles);
  useLoader.preload(TerrainLoader, terrainUrl(DIR, meta, level));
  useLoader.preload(CloudTextureLoader, cloudFiles);
  const hdr = useLoader(RGBELoader, HDR);
  const [skyMap] = useLoader(THREE.TextureLoader, PANORAMA);
  // Teren: near / mid / far (kolejność jak w `GROUND`, tak je czyta Terrain.jsx).
  const ground = useLoader(GroundTextureLoader, GROUND);
  // Ziemia oglądana pod płaskim kątem: bez anizotropii daleki plan to rozmyta maź. Na programowym
  // WebGL każda próbka kosztuje procesor, więc tam zostaje 1.
  const anisotropy = level === 'soft' ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy());
  // Obie maski pobrane od razu (przełączenie chmur nie czeka na sieć); wgrywa `warm` tylko aktywną — druga to
  // ~22 MB GPU, a na telefonie pamięć jest ciaśniejsza niż jedno wgranie przy pierwszym kliknięciu „Chmury”.
  const shadowMaps = useLoader(THREE.TextureLoader, shadowFiles);
  // Atlasy chmur (i paski `near`): rysuje je Clouds.jsx, ale wgrywa je już `warm` niżej, więc wczytuje je też tu —
  // ten sam adres i konstruktor, czyli trafienie w cache `useLoader`.
  const cloudMaps = useLoader(CloudTextureLoader, cloudFiles);
  /*
   * Konfiguracja tekstur RAZ na wczytaną teksturę, przed jej pierwszym wgraniem (`warm` niżej) — nie w memo
   * materiałów i bez `needsUpdate`: loader już podbił wersję, a ponowne `needsUpdate` wgrałoby teksturę
   * na GPU od nowa (dawniej każdy klik „Chmury” wgrywał ponownie ~150 MB, teraz powtórka po `warm` wróciłaby
   * do pierwszej klatki). Memo stoi PRZED `suspend`: po wznowieniu przelicza się, ale ustawia te same wartości.
   * Klucz to same tekstury (oraz `anisotropy`, stała na sesję); chmury zmieniają potem już tylko uniformy.
   * Atlasy chmur: ich `premultiplyAlpha` i brak przestrzeni barw (shader sam rozkodowuje kolor ekranowy po
   * zdjęciu alfy) wynikają z loadera (`CloudTextureLoader`, bitmaps.js) — przy bitmapie alfa jest przemnożona już
   * przy dekodowaniu i `premultiplyAlpha` tekstury MUSI zostać `false`, więc nie ustawia się go tu.
   */
  useMemo(() => {
    skyMap.colorSpace = THREE.SRGBColorSpace;
    skyMap.wrapS = THREE.RepeatWrapping;
    // Bez mipmap: `atan` skacze na ±π i mipmapa rysowałaby tam szew; panorama jest i tak powiększana.
    skyMap.minFilter = THREE.LinearFilter;
    skyMap.generateMipmaps = false;
    for (const t of ground) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
    }
  }, [skyMap, ground, anisotropy]);
  // Tekstury terenu to ~150 MB pamięci GPU — po wyjściu z Nieba mają zniknąć. Panorama i maski cieni to małe
  // `<img>`: zostają w cache `useLoader` i wgrywają się ponownie. Bitmapy terenu i atlasów chmur (CPU, ~200 MB)
  // zwalnia `releaseBitmaps` w efekcie niżej. Atlasy chmur dysponuje też Clouds.jsx (GPU).
  useEffect(() => () => skyMap.dispose(), [skyMap]);
  useEffect(() => () => ground.forEach((t) => t.dispose()), [ground]);
  useEffect(() => () => shadowMaps.forEach((t) => t.dispose()), [shadowMaps]);

  // Wgranie wszystkich tekstur i PMREM przed pierwszym renderem Nieba. Zawiesza komponent (Tunel zostaje na
  // scenie, napis się pali) do końca; klucz BEZ `clouds`, więc przełącznik chmur nie zawiesza ponownie.
  const env = suspend(
    () => warm(gl, [skyMap, ...ground, shadowMaps[clouds ? 0 : 1], ...cloudMaps], hdr, holdRelease, level, cloudFiles),
    [WARM, level]
  );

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
    // Wgrane i policzone przez `warm`; od montowania sprząta komponent, nie `holdRelease`.
    holdRelease(null);
    scene.environment = env;
    scene.environmentIntensity = exposure * SKY_LIGHT.env;
    scene.environmentRotation.y = (-WORLD_YAW_DEG * Math.PI) / 180;
    return () => {
      scene.environment = null;
      scene.environmentIntensity = 1;
      scene.environmentRotation.y = 0;
      // Zwolnienie z opóźnieniem: StrictMode (dev) odpina i podpina efekt od razu, a `env` jest teraz z cache,
      // nie liczony w efekcie — zwolniony wrócił by czarnym odbiciem, a zamknięta bitmapa nie wgrałaby się
      // ponownie. Prawdziwe wyjście z Nieba nie podpina go z powrotem; czyści też wpis, żeby ponowne wejście
      // policzyło środowisko od nowa, i zwalnia bitmapy (tekstury są już zwolnione przez efekty wyżej i w Clouds).
      setTimeout(() => {
        if (scene.environment === env) return;
        env.dispose();
        clear([WARM, level]);
        releaseBitmaps(cloudFiles);
      });
    };
  }, [scene, env, exposure, level, holdRelease, cloudFiles]);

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
            textures={ground}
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
