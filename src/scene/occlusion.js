/**
 * Nic nie zasłania tunelu (właściciel 2026-12-30). Meble, sprzęt i ludzie w sali mają w wierzchołkach obrys całego
 * przedmiotu (`thing` w `tools/blender-hala/geom.py`): środek, promień, wysokość. Gdy taki walec stanie między kamerą
 * a komorą, znika cały, a nie w połowie; na granicy rozsypuje się w piksele, więc nie mruga.
 */
const RULE = `
float occlusionHide(vec4 o) { // x, z, promień (ujemny: wisi), wysokość
  float r = abs(o.z);
  float D = length(cameraPosition.xz);
  if (r < 0.05 || r > 7.5 || D < 3.2) return 0.0;
  vec2 dir = -cameraPosition.xz / D;
  vec2 q = o.xy - cameraPosition.xz;
  float s = dot(q, dir);
  float l = abs(q.x * dir.y - q.y * dir.x);
  float side = l - r - max(s, 0.0) * 2.6 / sqrt(D * D - 6.76);
  // Przed szybą: bliżej kamery niż jej krzywizna w tym miejscu.
  float front = D - sqrt(max(6.76 - l * l, 0.0));
  float near = (1.0 - step(front, s)) * step(-r, s);
  // Wzrok biegnie od oka do bliższego brzegu siatki (y = 0) i do górnego pierścienia (y = 5).
  float t = clamp(s / (D - 2.3), 0.0, 1.0);
  float low = cameraPosition.y * (1.0 - t), high = mix(cameraPosition.y, 5.0, t);
  float tall = o.z > 0.0 ? smoothstep(0.0, 0.04, o.w - low) : 1.0 - smoothstep(0.0, 0.15, o.w - high);
  return (1.0 - smoothstep(0.0, 0.015, side)) * near * tall;
}`;

const VERTEX = `
attribute vec2 occA; attribute vec2 occB;
varying float vHide;
${RULE}`;

/** Podłoga: `bare` to mapa światła bez ruchomych rzeczy; po znikniętym przedmiocie nie zostaje jego cień. */
export const FLOOR_RULE = `${RULE}
// Ten sam klin od oka do tunelu co wyżej, ale z miękkim brzegiem: twarda granica dwóch map wyglądała jak szew.
float floorEdge(vec2 at) {
  float D = length(cameraPosition.xz);
  if (D < 3.2) return 0.0;
  vec2 dir = -cameraPosition.xz / D;
  vec2 q = at - cameraPosition.xz;
  float s = dot(q, dir), l = abs(q.x * dir.y - q.y * dir.x);
  float side = l - max(s, 0.0) * 2.6 / sqrt(D * D - 6.76);
  float front = D - sqrt(max(6.76 - l * l, 0.0));
  // Dalej niż tu rzeczy do metra wysokości zostają w kadrze, więc zostaje i ich cień.
  float low = cameraPosition.y * (1.0 - clamp(s / (D - 2.3), 0.0, 1.0));
  return (1.0 - smoothstep(0.85, 1.25, low)) * (1.0 - smoothstep(0.2, 1.1, side)) * (1.0 - smoothstep(front - 0.1, front + 0.5, s)) * smoothstep(-1.0, 0.0, s);
}
float floorHide(vec3 p) {
  // Śluza przy drzwiach jest większa niż reszta: jej podłoga i cień wymieniają się w całości razem z nią.
  float lock = occlusionHide(vec4(2.69, 2.69, 1.5, 4.6)) * (1.0 - smoothstep(2.7, 3.5, distance(p.xz, vec2(3.0))));
  return max(floorEdge(p.xz), lock);
}`;

const FRAGMENT = `
varying float vHide;`;

const DISCARD = `
  if (vHide > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vHide) discard;`;

/** Dokłada znikanie do gotowego materiału three. */
export function hideable(material) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.bind(material);
  const own = before.toString();
  material.onBeforeCompile = (shader, gl) => {
    before.call(material, shader, gl);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHide = occlusionHide(vec4((occA - 0.5) * vec2(64.0, -64.0), (occB - 0.5) * vec2(16.0, -16.0))); // glTF odwraca v');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT}`)
      .replace('#include <clipping_planes_fragment>', `${DISCARD}\n#include <clipping_planes_fragment>`);
  };
  material.customProgramCacheKey = () => `hide|${own}|${key()}`;
  return material;
}

/** Obrys przedmiotu przychodzi z pliku jako trzecia i czwarta para UV. */
export function withOutline(geometry) {
  const { uv2, uv3 } = geometry.attributes;
  if (uv2 && uv3 && !geometry.attributes.occA) geometry.setAttribute('occA', uv2).setAttribute('occB', uv3);
  return Boolean(geometry.attributes.occA);
}

/** Wykładzina: ten sam wybór mapy światła co na dębie (`glossMaterial`), dołożony do materiału three. */
export function bareFloor(material, bare) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bare = { value: bare };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFloor; uniform sampler2D bare;${FLOOR_RULE}`)
      // Język wykładziny w śluzie znika razem z nią; pod spodem leży dąb.
      .replace(
        '#include <clipping_planes_fragment>',
        'if (length(vFloor.xz) > 4.4 && occlusionHide(vec4(2.69, 2.69, 1.5, 4.6)) > 0.5) discard;\n#include <clipping_planes_fragment>'
      )
      .replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', 'vec4 lightMapTexel = mix(texture2D(lightMap, vLightMapUv), texture2D(bare, vLightMapUv), floorHide(vFloor));');
  };
  material.customProgramCacheKey = () => 'bare-floor';
  return material;
}
