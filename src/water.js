import * as THREE from 'three';
import { STREAM, WATER_Y, distToPath, streamFrame } from './layout.js';
import { fbm, mulberry32, smoothstep } from './noise.js';

const VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec2 vUv;
varying vec3 vFlow;

void main() {
  vUv = uv;
  vFlow = normal;
  float across = abs(uv.x * 2.0 - 1.0);
  float along = dot(position.xz, normalize(normal.xz + vec2(0.0001)));
  float wave = sin(along * 0.16 + uTime * 0.55) * 0.05 * (1.0 - across);
  wave += sin(along * 0.47 - uTime * 0.85) * 0.018 * (1.0 - across * 0.6);
  vec3 p = position;
  p.y += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonIntensity;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform float uNight;
varying vec3 vWorld;
varying vec2 vUv;
varying vec3 vFlow;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  vec2 flow = normalize(vFlow.xz + vec2(0.0001));
  vec2 side = vec2(-flow.y, flow.x);
  float axial = dot(vWorld.xz, flow);
  float lateral = dot(vWorld.xz, side);

  float n1 = noise(vec2(lateral * 0.18, axial * 0.04 - uTime * 0.22));
  float n2 = noise(vec2(lateral * 0.46 + 3.1, axial * 0.11 - uTime * 0.4));
  float n3 = noise(vec2(lateral * 1.15 + 8.0, axial * 0.32 - uTime * 0.58));

  vec3 deep = mix(vec3(0.035, 0.055, 0.032), vec3(0.055, 0.085, 0.048), n1);
  vec3 leaf = vec3(0.09, 0.18, 0.09);
  vec3 silt = vec3(0.16, 0.15, 0.07);
  vec3 body = mix(leaf, silt, n2);
  vec3 shoal = vec3(0.20, 0.21, 0.11);
  float shoalT = smoothstep(0.28, 0.92, across);
  vec3 water = mix(deep, body, smoothstep(0.0, 0.55, across));
  water = mix(water, shoal, shoalT * 0.72);

  float thread = exp(-pow(lateral * 0.06 + (n1 - 0.5) * 2.0, 2.0));
  water += vec3(0.16, 0.18, 0.08) * thread * (1.0 - shoalT) * 0.35;

  float foam = smoothstep(0.72, 0.98, across) * smoothstep(0.45, 0.82, n3);
  water = mix(water, vec3(0.48, 0.50, 0.34), foam * 0.45);
  water = mix(water, vec3(0.018, 0.028, 0.02), uNight * 0.72);

  vec3 normal = normalize(vec3((n2 - n3) * 1.35, 1.0, (n1 - 0.5) * 0.9));
  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 refl = reflect(-viewDir, normal);
  float skyH = clamp(refl.y * 0.85 + 0.18, 0.0, 1.0);
  vec3 sky = mix(uHorizon, uZenith, pow(skyH, 0.65));
  sky = mix(sky, vec3(0.45, 0.50, 0.38), 0.55);
  float fres = pow(1.0 - clamp(dot(viewDir, normal), 0.0, 1.0), 2.5);
  vec3 col = mix(water, sky, fres * 0.16 * (1.0 - uNight * 0.45));

  vec3 sunHalf = normalize(normalize(uSunDir) + viewDir);
  float sunSpec = pow(max(dot(normal, sunHalf), 0.0), 40.0) * uSunIntensity;
  vec3 moonHalf = normalize(normalize(uMoonDir) + viewDir);
  float moonSpec = pow(max(dot(normal, moonHalf), 0.0), 36.0) * uMoonIntensity;
  col += uSunColor * sunSpec * 0.5;
  col += uMoonColor * moonSpec * 0.7;
  col += vec3(0.55, 0.58, 0.42) * thread * n2 * 0.08 * (1.0 - uNight);

  float farFade = smoothstep(2400.0, 6200.0, length(vWorld.xz));
  col = mix(col, uHorizon, farFade);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const COLS = 7;

export function streamHalfWidth(i) {
  const f = streamFrame(i);
  const away = smoothstep(540, 1100, Math.hypot(f.x, f.z));
  const village = 11.4 + Math.sin(f.z * 0.011) * 3.6 + Math.sin(f.x * 0.017 + 0.6) * 1.8;
  const n = fbm(f.x * 0.0036 + 1.7, f.z * 0.0036, 3);
  const n2 = fbm(f.x * 0.009 + 8.4, f.z * 0.008, 2);
  const wild = 8.6 + n * 8.4 + (n2 - 0.5) * 3.4;
  const prev = streamFrame(Math.max(0, i - 4));
  const next = streamFrame(Math.min(STREAM.length - 1, i + 4));
  const turn = Math.abs(prev.tx * next.tz - prev.tz * next.tx);
  const pool = Math.min(1, turn * 4.5) * away * 3.2;
  return Math.max(7.2, village * (1 - away) + wild * away) + pool;
}

export function createWater(scene, terrain) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const count = STREAM.length;

  for (let i = 0; i < count; i += 1) {
    const f = streamFrame(i);
    const half = streamHalfWidth(i);
    const along = i * 0.08;
    const away = smoothstep(540, 1100, Math.hypot(f.x, f.z));
    const prev = streamFrame(Math.max(0, i - 4));
    const next = streamFrame(Math.min(count - 1, i + 4));
    const turn = prev.tx * next.tz - prev.tz * next.tx;
    const bulge = Math.max(-1, Math.min(1, turn * 5)) * away * 4.4;
    for (let c = 0; c < COLS; c += 1) {
      const u = c / (COLS - 1);
      const side = u * 2 - 1;
      const ragged = c === 0 || c === COLS - 1 ? 1 : c === 1 || c === COLS - 2 ? 0.35 : 0;
      const edgeAmp = ragged * Math.min(1.15 + away * 2.2, half * 0.16);
      const edge = Math.sin(i * 0.23 + c * 1.7) * edgeAmp + Math.sin(i * 0.071 + 2) * edgeAmp * 0.4;
      const reach = side * half + bulge + edge;
      positions.push(f.x + f.sx * reach, WATER_Y, f.z + f.sz * reach);
      normals.push(f.tx, 0, f.tz);
      uvs.push(u, along);
    }
  }
  for (let i = 0; i < count - 1; i += 1) {
    for (let c = 0; c < COLS - 1; c += 1) {
      const v00 = i * COLS + c;
      const v10 = v00 + 1;
      const v01 = v00 + COLS;
      const v11 = v01 + 1;
      indices.push(v00, v10, v01, v10, v11, v01);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color('#fff1d4') },
    uSunIntensity: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoonColor: { value: new THREE.Color('#d5def8') },
    uMoonIntensity: { value: 0 },
    uHorizon: { value: new THREE.Color('#e7f0e6') },
    uZenith: { value: new THREE.Color('#b9d0cb') },
    uNight: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'stream';
  mesh.renderOrder = 2;
  scene.add(mesh);
  addStones(scene);
  addShoreRocks(scene, terrain);

  return {
    update(env) {
      uniforms.uTime.value = env.seconds;
      uniforms.uSunDir.value.copy(env.sunDir);
      uniforms.uMoonDir.value.copy(env.moonDir);
      uniforms.uSunColor.value.copy(env.sunColor);
      uniforms.uMoonColor.value.copy(env.moonColor);
      uniforms.uSunIntensity.value = env.sunIntensity;
      uniforms.uMoonIntensity.value = env.moonIntensity;
      uniforms.uHorizon.value.copy(env.horizon);
      uniforms.uZenith.value.copy(env.zenith);
      uniforms.uNight.value = env.night;
    },
  };
}

function addStones(scene) {
  const geo = new THREE.DodecahedronGeometry(0.42, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#c2bbb0', roughness: 0.94, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, 48);
  const dummy = new THREE.Object3D();
  let n = 0;
  const stride = Math.max(1, Math.floor(STREAM.length / 220));
  for (let i = 0; i < STREAM.length && n < 48; i += stride) {
    const f = streamFrame(i);
    if (Math.hypot(f.x, f.z) > 820) continue;
    const side = (n % 2 === 0 ? 1 : -1) * (streamHalfWidth(i) - 1.1);
    dummy.position.set(f.x + f.sx * side, WATER_Y + 0.08, f.z + f.sz * side);
    dummy.rotation.set(n * 0.4, i * 0.7, n * 0.2);
    const s = 0.7 + (i % 5) * 0.16;
    dummy.scale.set(s * 1.5, s * 0.45, s * 1.1);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
    n += 1;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function addShoreRocks(scene, terrain) {
  const geo = new THREE.DodecahedronGeometry(0.28, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, 180);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const rand = mulberry32(41);
  let n = 0;
  for (let i = 6; i < STREAM.length - 6 && n < 170; i += 7) {
    if (rand() > 0.55) continue;
    const f = streamFrame(i);
    if (Math.hypot(f.x, f.z) > 1100) continue;
    const side = rand() < 0.5 ? 1 : -1;
    const half = streamHalfWidth(i);
    const count = rand() < 0.34 ? 1 : 2 + Math.floor(rand() * 3);
    const spread = 0.8 + rand() * 1.5;
    const bank = half + 1.1;
    for (let k = 0; k < count && n < 180; k += 1) {
      const along = (rand() - 0.5) * spread * 2.4;
      const out = bank + rand() * spread;
      const x = f.x + f.sx * side * out + f.tx * along;
      const z = f.z + f.sz * side * out + f.tz * along;
      if (distToPath(x, z) < 3.4) continue;
      const ground = terrain.sampleHeight(x, z);
      dummy.position.set(x, ground + 0.04, z);
      dummy.rotation.set(rand() * 0.7, rand() * Math.PI * 2, rand() * 0.55);
      const s = 0.55 + rand() * rand() * 1.35;
      dummy.scale.set(s * (0.85 + rand() * 0.9), s * (0.18 + rand() * 0.22), s * (0.7 + rand() * 0.85));
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      color.setRGB(0.16 + rand() * 0.1, 0.15 + rand() * 0.09, 0.13 + rand() * 0.08, THREE.SRGBColorSpace);
      mesh.setColorAt(n, color);
      n += 1;
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}
