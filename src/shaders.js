import * as THREE from 'three';

const lampSlots = Array.from({ length: 48 }, () => new THREE.Vector4(0, -500, 0, 0));
let lampCount = 0;

export function registerLamp(x, y, z, weight = 1) {
  if (lampCount >= lampSlots.length) return;
  lampSlots[lampCount].set(x, y, z, weight);
  lampCount += 1;
}

export const LAMP_LAYER = 1;

const registry = [];

const WHITE = new Uint8Array([255, 255, 255, 255]);
const whiteMap = new THREE.DataTexture(WHITE, 1, 1);
whiteMap.needsUpdate = true;
whiteMap.colorSpace = THREE.SRGBColorSpace;

const VERT = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>

uniform float uTime;
uniform float uWind;
varying vec3 vWorld;
varying vec3 vWorldNormal;

void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <normal_vertex>
  #include <begin_vertex>

  #ifdef USE_INSTANCING
    vec3 iPos = instanceMatrix[3].xyz;
  #else
    vec3 iPos = vec3(0.0);
  #endif
  float phase = iPos.x * 0.17 + iPos.z * 0.11;
  float sway = sin(uTime * 0.62 + phase);
  float sway2 = cos(uTime * 0.47 + phase * 1.37);
  float mask = smoothstep(-0.15, 0.85, position.y);
  transformed.x += sway * mask * uWind;
  transformed.z += sway2 * mask * uWind * 0.85;
  transformed.y += sin(uTime * 0.8 + phase) * mask * uWind * 0.12;

  #include <project_vertex>
  #include <logdepthbuf_vertex>

  vec4 twWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    twWorld = instanceMatrix * twWorld;
  #endif
  twWorld = modelMatrix * twWorld;
  vWorld = twWorld.xyz;
  vWorldNormal = normalize(inverseTransformDirection(transformedNormal, viewMatrix));

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <color_pars_fragment>
#include <shadowmap_pars_fragment>
uniform bool receiveShadow;
#include <shadowmask_pars_fragment>
#include <logdepthbuf_pars_fragment>

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonIntensity;
uniform vec3 uAmbient;
uniform vec3 uSkyFill;
uniform vec3 uGroundFill;
uniform float uFill;
uniform float uNight;
uniform float uLampStrength;
uniform vec4 uLamps[48];
uniform float uSpeckle;
uniform float uNightShift;
uniform float uDetail;
uniform float uCloud;
uniform float uTime;
uniform sampler2D uMap;
uniform float uMapStrength;
uniform float uMapScale;
varying vec3 vWorld;
varying vec3 vWorldNormal;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float n2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

vec3 sampleMap(vec3 pos, vec3 normal) {
  vec3 n = abs(normal);
  n = max(n, vec3(0.001));
  n /= n.x + n.y + n.z;
  vec3 x = texture2D(uMap, pos.yz).rgb;
  vec3 y = texture2D(uMap, pos.xz).rgb;
  vec3 z = texture2D(uMap, pos.xy).rgb;
  return x * n.x + y * n.y + z * n.z;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 albedo = vColor;
  float micro = n2(vWorld.xz * 0.9 + vWorld.y) * 0.65 + n2(vWorld.xz * 2.8) * 0.35;
  albedo *= mix(1.0, 0.84 + 0.28 * micro, uDetail);
  if (uMapStrength > 0.001) {
    vec3 tex = sRGBTransferEOTF(vec4(sampleMap(vWorld * uMapScale, normalize(vWorldNormal)), 1.0)).rgb;
    albedo *= mix(vec3(1.0), tex, uMapStrength);
  }

  vec3 nightAlbedo = vec3(albedo.r * 0.55, albedo.g * 0.42, albedo.b * 0.62 + 0.1);
  albedo = mix(albedo, nightAlbedo, uNight * uNightShift);

  float spark = step(0.972, n2(vWorld.xz * 1.65 + vec2(vWorld.y * 1.2, 3.7)));
  albedo = mix(albedo, vec3(1.0, 0.96, 0.97), spark * uSpeckle);

  vec3 N = normalize(vWorldNormal);
  float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 fill = mix(uGroundFill, uSkyFill, hemi) * uFill;

  float sunWrap = clamp(dot(N, uSunDir) * 0.75 + 0.12, 0.0, 1.0);
  float moonWrap = clamp(dot(N, uMoonDir) * 0.8 + 0.1, 0.0, 1.0);
  float shadow = mix(0.38, 1.0, getShadowMask());
  float clouds = mix(0.76, 1.0, smoothstep(0.32, 0.78, n2(vWorld.xz * 0.0055 + vec2(uTime * 0.004, -uTime * 0.0015))));
  float cloudMix = mix(1.0, clouds, uCloud * (1.0 - uNight));

  vec3 col = albedo * (uAmbient + fill);
  col += albedo * uSunColor * sunWrap * shadow * cloudMix * uSunIntensity;
  col += albedo * uMoonColor * moonWrap * uMoonIntensity;

  vec3 lamps = vec3(0.0);
  if (uLampStrength > 0.0) {
    for (int i = 0; i < 48; i++) {
      vec4 lamp = uLamps[i];
      float d = distance(vWorld.xz, lamp.xz);
      vec3 contrib = vec3(1.0, 0.62, 0.3) * exp(-d * d / 28.0) * lamp.w;
      lamps = max(lamps, contrib);
    }
  }
  col += lamps * uLampStrength;

  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
  #include <colorspace_fragment>
}
`;

export function createLitMaterial(options = {}) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    THREE.UniformsLib.lights,
    {
      uTime: { value: 0 },
      uWind: { value: options.wind ?? 0 },
      uSpeckle: { value: options.speckle ?? 0 },
      uNightShift: { value: options.nightShift ?? 0 },
      uDetail: { value: options.detail ?? 0 },
      uCloud: { value: options.cloud ?? 0 },
      uMap: { value: options.map ?? whiteMap },
      uMapStrength: { value: options.map ? (options.mapStrength ?? 0.65) : 0 },
      uMapScale: { value: options.mapScale ?? 0.35 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color('#fff1d2') },
      uSunIntensity: { value: 1 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonColor: { value: new THREE.Color('#c9d6ff') },
      uMoonIntensity: { value: 0 },
      uAmbient: { value: new THREE.Color('#ffffff') },
      uSkyFill: { value: new THREE.Color('#d5e4dc') },
      uGroundFill: { value: new THREE.Color('#7d8a58') },
      uFill: { value: 0.45 },
      uNight: { value: 0 },
      uLampStrength: { value: 0 },
      uLamps: { value: lampSlots },
    },
  ]);

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: true,
    fog: true,
    vertexColors: true,
    side: options.side ?? THREE.FrontSide,
  });
  if (options.polygonOffset) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = -1;
  }
  registry.push(material);
  return material;
}

export function paintWhite(geometry) {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  colors.fill(1);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function updateLitMaterials(env) {
  for (let i = 0; i < registry.length; i += 1) {
    const u = registry[i].uniforms;
    u.uTime.value = env.seconds;
    u.uSunDir.value.copy(env.sunDir);
    u.uMoonDir.value.copy(env.moonDir);
    u.uSunColor.value.copy(env.sunColor);
    u.uMoonColor.value.copy(env.moonColor);
    u.uSunIntensity.value = env.sunIntensity;
    u.uMoonIntensity.value = env.moonIntensity;
    u.uAmbient.value.copy(env.ambient);
    u.uSkyFill.value.copy(env.skyFill);
    u.uGroundFill.value.copy(env.groundFill);
    u.uFill.value = env.fill;
    u.uNight.value = env.night;
    u.uLampStrength.value = env.lamps * 1.35;
  }
}
