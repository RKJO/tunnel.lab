/**
 * Teren Nieba (spec 2026-10-10, sekcja 4): parser siatki i fragment GLSL trzech zagnieżdżonych
 * tekstur. Bez three.js — testy w Node (`sky.test.mjs`); materiał składa `Terrain.jsx`.
 */

/**
 * `terrain-<poziom>.bin`: LE `Uint32 nVerts, Uint32 nIdx, Float32[nVerts×3], Uint32[nIdx]`,
 * pozycje już w układzie świata. Widoki na bufor, bez kopii.
 * ponytail: typowane tablice czytają w kolejności bajtów maszyny — każda przeglądarka, na której
 * to chodzi, jest little-endian; DataView, gdyby kiedyś nie była.
 */
export function parseTerrain(buffer) {
  if (buffer.byteLength < 8) throw new Error('terrain.bin: plik krótszy niż nagłówek');
  const [nVerts, nIdx] = new Uint32Array(buffer, 0, 2);
  const indexAt = 8 + nVerts * 12;
  if (buffer.byteLength !== indexAt + nIdx * 4 || nIdx % 3 !== 0) {
    throw new Error(`terrain.bin: ${buffer.byteLength} B nie pasuje do ${nVerts} wierzchołków i ${nIdx} indeksów`);
  }
  return {
    positions: new Float32Array(buffer, 8, nVerts * 3),
    index: new Uint32Array(buffer, indexAt, nIdx),
  };
}

/**
 * `terrain-<poziom>.bin.gz` (produkcja nie kompresuje, docs/niebo-ladowanie.md, krok 3): bajty `1f 8b` →
 * rozpakowanie w przeglądarce. Bez nagłówka gzip bufor wraca bez zmian (gdyby serwer sam dodał Content-Encoding).
 */
export async function gunzipIfNeeded(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head.length < 2 || head[0] !== 0x1f || head[1] !== 0x8b) return buffer;
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** `bounds` z terrain.json → (xMin, zMin, 1/szer., 1/wys.) dla `terrainUv` w shaderze. */
export const boundsBox = ({ xMin, xMax, zMin, zMax }) => [xMin, zMin, 1 / (xMax - xMin), 1 / (zMax - zMin)];

/**
 * Kolor terenu z pozycji świata XZ: far (satelita, całość) → mid (ortofoto) → near (ortofoto przy osi),
 * każda bliższa wchodzi miękko na 6% swojego brzegu. Wiersz 0 obrazu = północ = najmniejsze z, a three.js
 * odwraca obraz w pionie, stąd `1 − v`.
 * Na końcu korekta barwy (`TERRAIN_GRADE` albo `SKY_FAIR` w sky.js) i wzmocnienie.
 * Poza zasięgiem satelity (kołnierz do horyzontu) i tuż przed jej brzegiem próbka idzie z bardzo małej
 * mipmapy przyciętej do krawędzi — średni kolor okolicy zamiast smug z ostatniego rzędu pikseli.
 */
export const TERRAIN_GLSL = /* glsl */ `
uniform sampler2D uNear;
uniform sampler2D uMid;
uniform sampler2D uFar;
uniform vec4 uNearBox;
uniform vec4 uMidBox;
uniform vec4 uFarBox;
uniform vec3 uGain;
uniform float uSaturation;
uniform sampler2D uShadow;
uniform vec4 uShadowBox;
uniform vec2 uSunSlope;
uniform vec3 uShade;
vec2 terrainUv(vec4 box, vec2 xz) {
  vec2 uv = (xz - box.xy) * box.zw;
  return vec2(uv.x, 1.0 - uv.y);
}
float terrainEdge(vec2 uv) {
  vec2 e = min(uv, 1.0 - uv);
  return min(e.x, e.y);
}
vec3 terrainColor(vec2 xz) {
  vec2 uvF = terrainUv(uFarBox, xz);
  float blur = 1.0 - smoothstep(0.0, 0.03, terrainEdge(uvF));
  vec3 c = texture2D(uFar, uvF).rgb;
  // Poziom mipmapy jawnie: przycięte UV ma zerową pochodną wzdłuż smugi, więc filtr anizotropowy sam wybrałby ostry.
  if (blur > 0.0) c = mix(c, textureLod(uFar, clamp(uvF, 0.0, 1.0), 8.0).rgb, blur);
  vec2 uvM = terrainUv(uMidBox, xz);
  c = mix(c, texture2D(uMid, uvM).rgb, smoothstep(0.0, 0.06, terrainEdge(uvM)));
  vec2 uvN = terrainUv(uNearBox, xz);
  c = mix(c, texture2D(uNear, uvN).rgb, smoothstep(0.0, 0.06, terrainEdge(uvN)));
  return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSaturation) * uGain;
}
// Cień chmur: maska leży na poziomie morza (cumulus.py, shadow_mask), punkt terenu cofa się do niej promieniem słońca.
vec3 terrainShade(vec3 p) {
  return mix(vec3(1.0), uShade, texture2D(uShadow, terrainUv(uShadowBox, p.xz - uSunSlope * p.y)).r);
}
`;
