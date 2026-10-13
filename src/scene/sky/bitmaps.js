import * as THREE from 'three';

/*
 * Wczytywanie dużych tekstur Nieba przez `createImageBitmap` (krok 5 planu ładowania). `TextureLoader` oddaje
 * `<img>`, a `texImage2D` dekoduje go SYNCHRONICZNIE na wątku głównym (~1 s na komputerze, ~2 s na telefonie
 * łącznie). Bitmapa jest dekodowana poza wątkiem głównym, więc wgranie na GPU jest tanie.
 */

/**
 * Czy tekstury można wczytywać przez `createImageBitmap`. Warunek jak w `GLTFLoader` three.js: Safari < 17 i
 * Firefox < 98 nie obsługują opcji bitmapy (`imageOrientation`, `premultiplyAlpha`) albo robią to z błędami.
 * Przeglądarka bez wersji w napisie (Safari-podobna bez `Version/` i `OS n_`) dostaje bezpieczny zapas.
 * Czysta funkcja, bez sięgania po `navigator`, żeby dała się testować.
 */
export function supportsBitmaps(userAgent, hasCreateImageBitmap) {
  if (!hasCreateImageBitmap) return false;
  const firefox = userAgent.match(/Firefox\/(\d+)/);
  if (firefox) return Number(firefox[1]) >= 98;
  if (/^((?!chrome|android).)*safari/i.test(userAgent)) {
    // Safari: `Version/17.0`; Chrome/Firefox na iOS (silnik Safari): wersja systemu, `OS 17_0`.
    const version = userAgent.match(/Version\/(\d+)/) ?? userAgent.match(/OS (\d+)_/);
    return version ? Number(version[1]) >= 17 : false;
  }
  return true;
}

const BITMAPS = supportsBitmaps(
  typeof navigator === 'undefined' ? '' : navigator.userAgent,
  typeof createImageBitmap !== 'undefined'
);

/**
 * Loader bitmapowy z opcjami w KONSTRUKTORZE: `ImageBitmapLoader` czyta `options` dopiero po `fetch`, więc jedna
 * instancja z różnymi opcjami (R3F trzyma jedną instancję na klasę) to wyścig. Każde wywołanie fabryki to osobna
 * klasa, czyli osobna instancja. Zwraca `THREE.Texture` (nie surową bitmapę): `useLoader` oddaje to, co dostanie
 * `onLoad`. Orientację i alfę nakłada już `createImageBitmap`, a `flipY` / `premultiplyAlpha` tekstury są przy
 * bitmapie ignorowane przez WebGL (wzorzec z `GLTFLoader`), więc zostają `false`.
 */
const bitmapLoader = (options) =>
  class extends THREE.ImageBitmapLoader {
    constructor(manager) {
      super(manager);
      this.setOptions({ ...options });
    }

    load(url, onLoad, onProgress, onError) {
      return super.load(
        url,
        (bitmap) => {
          const texture = new THREE.Texture(bitmap);
          texture.flipY = false;
          texture.premultiplyAlpha = false;
          texture.needsUpdate = true;
          if (onLoad) onLoad(texture);
        },
        onProgress,
        onError
      );
    }
  };

/**
 * Atlas chmur trzyma kolor ekranowy pomnożony przez alfę, a shader chmur sam zdejmuje alfę (`c.rgb / c.a`):
 * wgranie ma zachować kolor pomnożony. Zapas bez bitmap robi to flagą tekstury przy `texImage2D`.
 */
class PremultipliedTextureLoader extends THREE.TextureLoader {
  load(url, onLoad, onProgress, onError) {
    return super.load(
      url,
      (texture) => {
        texture.premultiplyAlpha = true;
        if (onLoad) onLoad(texture);
      },
      onProgress,
      onError
    );
  }
}

/**
 * Wybrane konstruktory na całą sesję: preload modułowy i `useLoader` dostają TEN SAM (klucz cache `useLoader`
 * to `[Loader, ...adresy]`). Teren: orientacja jak `TextureLoader` (`flipY`), alfa bez zmian. Chmury: alfa
 * przemnożona już przy dekodowaniu. Przestrzeń barw i anizotropię ustawia SkyScenery.jsx (zależą od poziomu).
 */
export const GroundTextureLoader = BITMAPS
  ? bitmapLoader({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  : THREE.TextureLoader;
export const CloudTextureLoader = BITMAPS
  ? bitmapLoader({ imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' })
  : PremultipliedTextureLoader;
