import * as THREE from 'three';

/*
 * Poszycie samolotu: światło rozproszone (słońce, niebo, odbicie od ziemi) jest wypalone w Cycles, w czasie rzeczywistym
 * dochodzą tylko odbicia: niebo z mapy otoczenia i błysk słońca, zgaszony tam, gdzie wypał ma cień. Mapa `-nr`:
 * R, G = pochylenie normalnej, B = szorstkość.
 */

const swap = (src, chunk, code) => {
  const key = `#include <${chunk}>`;
  if (!src.includes(key)) throw new Error(`three.js: brak ${key}`); // po aktualizacji three ma paść głośno
  return src.replace(key, () => code);
};

const PARS = /* glsl */ `
varying vec3 vPlaneWorld;
uniform vec3 uSunDir;      // kierunek DO słońca, układ studia
uniform vec3 uSunE;        // E słońca / PI × ekspozycja (prostopadle)
uniform vec3 uGround;      // światło odbite od Podhala, E / PI × ekspozycja (rozproszone jest już w wypale)
uniform vec2 uShade;       // x: czerwień białej ściany w cieniu, y: błękit pełnego nieba (progi masek)
uniform float uGain;
uniform sampler2D uSky;
uniform vec2 uYaw;         // cos, sin obrotu studio → świat
uniform float uPlaneHaze;
`;

const ROUGH = /* glsl */ `
float roughnessFactor = roughness;
#ifdef USE_NORMALMAP
  vec3 nrTexel = texture2D( normalMap, vNormalMapUv ).rgb;
  roughnessFactor *= nrTexel.b;
#endif`;

const NORMAL = /* glsl */ `
#ifdef USE_NORMALMAP
  vec2 tilt = ( nrTexel.rg * 2.0 - 1.0 ) * normalScale;
  normal = normalize( tbn * vec3( tilt, sqrt( max( 1.0 - dot( tilt, tilt ), 0.04 ) ) ) );
#endif`;

const LIGHT = /* glsl */ `
vec3 geometryNormal = normal;
vec3 geometryViewDir = normalize( vViewPosition );
vec3 sunDir = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
vec3 upDir = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
float sunGeo = saturate( dot( nonPerturbedNormal, sunDir ) );
float sunBump = saturate( dot( normal, sunDir ) );

#ifdef USE_LIGHTMAP
  vec3 baked = texture2D( lightMap, vLightMapUv ).rgb * lightMapIntensity;
  // Ile słońca zostało w wypale: czerwień, bo słońce ma jej 17–60× więcej niż niebo.
  float sunVis = smoothstep( 0.25, 0.75, ( baked.r - uShade.x ) / ( uSunE.r * max( sunGeo, 0.05 ) ) );
  sunVis *= smoothstep( 0.0, 0.06, sunGeo );
  float skyVis = saturate( baked.b / uShade.y );
  // Wypał zna gładką normalną; nity i fale blachy dokładamy różnicą kosinusów.
  baked = max( baked + uSunE * sunVis * ( sunBump - sunGeo ), baked * 0.35 );
#else
  float sunVis = 1.0;
  float skyVis = 1.0;
  vec3 baked = uSunE * sunBump + getIBLIrradiance( normal ) * RECIPROCAL_PI + uGround * ( 0.5 - 0.5 * dot( normal, upDir ) );
#endif

vec3 oneBounce = vec3( 0.0 );
vec3 manyBounces = vec3( 0.0 );
computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, oneBounce, manyBounces );
vec3 scattered = oneBounce + manyBounces;
reflectedLight.indirectDiffuse += material.diffuseColor * baked * ( 1.0 - max3( scattered ) );

vec3 mirrored = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
mirrored += uGround * saturate( -1.5 * dot( reflect( -geometryViewDir, geometryNormal ), upDir ) );
reflectedLight.indirectSpecular += ( mirrored * oneBounce + baked * manyBounces ) * skyVis;
reflectedLight.directSpecular += PI * uSunE * sunBump * sunVis * 0.65 * BRDF_GGX( sunDir, geometryViewDir, geometryNormal, material );`;

const HAZE = /* glsl */ `
vec3 ray = vPlaneWorld - cameraPosition;
vec3 rayWorld = normalize( vec3( ray.x * uYaw.x + ray.z * uYaw.y, ray.y, ray.z * uYaw.x - ray.x * uYaw.y ) );
float rayElev = max( asin( clamp( rayWorld.y, -1.0, 1.0 ) ), 0.03 );
vec3 behind = texture2D( uSky, vec2( atan( rayWorld.z, rayWorld.x ) * 0.15915494 + 0.5, rayElev * 0.31830989 + 0.5 ) ).rgb;
gl_FragColor.rgb = mix( gl_FragColor.rgb, behind, 1.0 - exp( -length( ray ) / uPlaneHaze ) );
#include <colorspace_fragment>`;

/** Wspólne dla wszystkich materiałów samolotu: jedna zmiana działa na całość. */
export function planeUniforms({ sky, skyMap, exposure, sunDir, yawDeg }) {
  const yaw = (yawDeg * Math.PI) / 180;
  const k = exposure / Math.PI;
  return {
    uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    uSunE: { value: new THREE.Vector3(...sky.sunIrradiance).multiplyScalar(k) },
    uGround: { value: new THREE.Vector3(0.16, 0.15, 0.13) },
    uShade: { value: new THREE.Vector2(0.22, 0.12) },
    uGain: { value: 1 },
    uSky: { value: skyMap },
    uYaw: { value: new THREE.Vector2(Math.cos(yaw), Math.sin(yaw)) },
    uPlaneHaze: { value: 5000 },
    uCabin: { value: new THREE.Matrix4() },
    uBay: { value: new THREE.Vector3(0.95, 1.02, 1.06) },
  };
}

export function planeMaterial(params, { env, envIntensity, envYaw, lightScale = 1 }, uniforms) {
  const m = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 1, ...params });
  // Własna mapa, nie `scene.environment`: awatar może ciemnieć, a poszycie nie.
  m.envMap = env;
  m.envMapIntensity = envIntensity;
  m.envMapRotation.y = envYaw;
  m.lightMapIntensity = lightScale; // bez PI: nie przechodzi przez BRDF_Lambert
  m.normalScale.set(1, -1); // UV z glTF rośnie w dół
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = swap(`varying vec3 vPlaneWorld;\n${shader.vertexShader}`, 'project_vertex',
      '#include <project_vertex>\nvPlaneWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    let f = shader.fragmentShader;
    f = swap(f, 'lights_physical_pars_fragment', `#include <lights_physical_pars_fragment>\n${PARS}`);
    f = swap(f, 'roughnessmap_fragment', ROUGH);
    f = swap(f, 'normal_fragment_maps', NORMAL);
    f = swap(f, 'lights_fragment_begin', LIGHT);
    f = swap(f, 'lights_fragment_maps', '');
    f = swap(f, 'lights_fragment_end', '');
    f = swap(f, 'opaque_fragment', 'outgoingLight *= uGain;\n#include <opaque_fragment>');
    f = swap(f, 'colorspace_fragment', HAZE);
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'samolot-1';
  return m;
}

/*
 * Ludzie i pasy w kabinie: słońce tam nie sięga, więc zamiast świateł sceny jest jasny otwór bramy (z tyłu i trochę z dołu),
 * który słabnie w głąb, i resztka odbita od ścian. Współrzędne w układzie samolotu (`uCabin` = odwrotność jego macierzy).
 */
const CABIN = /* glsl */ `
vec3 geometryNormal = normal;
vec3 geometryViewDir = normalize( vViewPosition );
vec3 inCabin = ( uCabin * vec4( vPlaneWorld, 1.0 ) ).xyz;
vec3 cabinN = normalize( mat3( uCabin ) * inverseTransformDirection( normal, viewMatrix ) );
float near = 1.0 / ( 1.0 + pow( max( inCabin.x + 0.6, 0.0 ) / 1.5, 2.0 ) );
float facing = pow( saturate( 0.5 + 0.5 * dot( cabinN, vec3( -0.90, -0.10, 0.42 ) ) ), 1.6 );
float floorAo = mix( 0.45, 1.0, smoothstep( 0.0, 0.7, inCabin.y ) );
vec3 lit = ( uBay * near * facing + vec3( 0.075, 0.073, 0.070 ) * ( 0.7 + 0.3 * cabinN.y ) ) * floorAo;
reflectedLight.indirectDiffuse += material.diffuseColor * lit;
float fresnel = 0.04 + 0.96 * pow( 1.0 - saturate( dot( geometryViewDir, normal ) ), 5.0 );
vec3 bounced = mat3( uCabin ) * inverseTransformDirection( reflect( -geometryViewDir, normal ), viewMatrix );
float opening = smoothstep( 0.35, 0.8, dot( normalize( bounced ), vec3( -0.95, -0.05, 0.31 ) ) );
reflectedLight.indirectSpecular += uBay * ( 1.0 - material.roughness ) * ( fresnel + 0.05 ) * ( opening * 1.6 + 0.08 ) * near;`;

/** Materiał z modelu awatara przerobiony na światło kabiny; `tint` przebarwia kombinezon, zachowując jego fałdy. */
export function cabinMaterial(source, uniforms, tint = null) {
  const m = new THREE.MeshStandardMaterial({
    map: source.map ?? null, normalMap: source.normalMap ?? null, color: source.color ?? '#fff',
    roughness: source.roughness ?? 0.8, metalness: 0, side: source.side ?? THREE.FrontSide,
  });
  const own = { ...uniforms, uTint: { value: tint ? new THREE.Color(tint) : new THREE.Color(0, 0, 0) } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = swap(`varying vec3 vPlaneWorld;\n${shader.vertexShader}`, 'project_vertex',
      '#include <project_vertex>\nvPlaneWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    let f = `varying vec3 vPlaneWorld;\nuniform mat4 uCabin;\nuniform vec3 uBay;\nuniform vec3 uTint;\n${shader.fragmentShader}`;
    if (tint) {
      f = swap(f, 'map_fragment', `#include <map_fragment>
        float grey = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uTint * ( 0.35 + 5.0 * grey ), 0.8 );`);
    }
    f = swap(f, 'lights_fragment_begin', CABIN);
    f = swap(f, 'lights_fragment_maps', '');
    f = swap(f, 'lights_fragment_end', '');
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `kabina-${Boolean(tint)}`;
  return m;
}

/** Tarcza śmigła: smuga z tekstury kręci się w UV, błysk słońca stoi tam, gdzie łopata jest prostopadła do H. */
export function discMaterial(map, uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, uSpin: { value: 0 }, uSunDir: uniforms.uSunDir, uSunE: uniforms.uSunE },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vRadial; varying vec3 vWorld;
      void main() {
        vUv = uv - 0.5;
        vRadial = mat3( modelMatrix ) * position; // tarcza ma zero w piaście
        vec4 w = modelMatrix * vec4( position, 1.0 );
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform float uSpin; uniform vec3 uSunDir; uniform vec3 uSunE;
      varying vec2 vUv; varying vec3 vRadial; varying vec3 vWorld;
      void main() {
        float c = cos( uSpin ), s = sin( uSpin );
        vec4 t = texture2D( map, mat2( c, s, -s, c ) * vUv + 0.5 );
        vec3 halfway = normalize( uSunDir + normalize( cameraPosition - vWorld ) );
        float along = dot( normalize( vRadial + 1e-5 ), halfway );
        float glint = exp( -along * along * 25.0 ) * step( length( vUv ), 0.49 );
        vec3 color = t.rgb * ( uSunE * 0.35 + 0.15 ) + uSunE * glint * 0.2;
        gl_FragColor = vec4( color, clamp( t.a + 0.10 * glint, 0.0, 1.0 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
