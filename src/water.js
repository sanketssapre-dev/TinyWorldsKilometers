import * as THREE from 'three';
import { STREAM, WATER_Y, streamFrame } from './layout.js';

const VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec2 vUv;
varying vec3 vFlow;

void main() {
  vUv = uv;
  vec3 p = position;
  float wave = sin(p.x * 0.35 + position.z * 0.08 + uTime * 0.8) * 0.035;
  wave += sin(p.z * 0.22 - uTime * 0.55) * 0.025;
  p.y += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vFlow = normal;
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
  vec2 flow = normalize(vFlow.xz + vec2(0.0001));
  vec2 uv = vWorld.xz * 0.08 - flow * uTime * 0.18;
  float n = noise(uv);
  float n2 = noise(uv * 2.2 + vec2(4.0, uTime * 0.07));
  float hx = n - noise(uv + vec2(0.08, 0.0));
  float hz = n2 - noise(uv + vec2(0.0, 0.08));
  vec3 normal = normalize(vec3(hx * 1.6, 1.0, hz * 1.6));

  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 refl = reflect(-viewDir, normal);
  float skyH = clamp(refl.y * 0.8 + 0.15, 0.0, 1.0);
  vec3 sky = mix(uHorizon, uZenith, pow(skyH, 0.65));
  vec3 veg = mix(vec3(0.35, 0.48, 0.32), vec3(0.72, 0.4, 0.48), noise(vWorld.xz * 0.02));
  veg = mix(veg, vec3(0.18, 0.22, 0.28), uNight);
  vec3 reflected = mix(veg, sky, smoothstep(-0.1, 0.45, refl.y));

  vec3 water = mix(vec3(0.05, 0.42, 0.52), vec3(0.16, 0.66, 0.7), n2);
  water = mix(water, vec3(0.03, 0.16, 0.26), uNight * 0.72);
  float fres = pow(1.0 - clamp(dot(viewDir, normal), 0.0, 1.0), 3.0);
  vec3 col = mix(water, reflected, fres * 0.22 + 0.05);

  vec3 sunHalf = normalize(normalize(uSunDir) + viewDir);
  float sunSpec = pow(max(dot(normal, sunHalf), 0.0), 90.0) * uSunIntensity;
  vec3 moonHalf = normalize(normalize(uMoonDir) + viewDir);
  float moonSpec = pow(max(dot(normal, moonHalf), 0.0), 70.0) * uMoonIntensity;
  col += uSunColor * sunSpec * 0.85;
  col += uMoonColor * moonSpec * 0.9;
  col += vec3(0.7, 0.85, 0.8) * pow(n, 8.0) * 0.08 * (0.3 + uNight);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function createWater(scene) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const count = STREAM.length;

  for (let i = 0; i < count; i += 1) {
    const f = streamFrame(i);
    const along = i / 18;
    const half = 11.5 + Math.sin(i * 0.11) * 2.2 + Math.sin(i * 0.037) * 1.4;
    positions.push(f.x + f.sx * half, WATER_Y, f.z + f.sz * half);
    positions.push(f.x - f.sx * half, WATER_Y, f.z - f.sz * half);
    normals.push(f.tx, 0, f.tz, f.tx, 0, f.tz);
    uvs.push(0, along, 1, along);
  }
  for (let i = 0; i < count - 1; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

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
  // The ribbon stores flow in the normal slot before lighting normals are rebuilt.
  // Restore flow into a dedicated attribute the shader reads as vFlow via normal,
  // after computeVertexNormals would wipe it. Keep flow in the normal attribute
  // and skip computeVertexNormals — the fragment builds its own ripple normal.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'stream';
  mesh.renderOrder = 2;
  scene.add(mesh);

  addPads(scene);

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

function addPads(scene) {
  const geo = new THREE.CircleGeometry(1, 8);
  const mat = new THREE.MeshStandardMaterial({
    color: '#3f6a3a',
    roughness: 0.85,
    metalness: 0,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, 28);
  const dummy = new THREE.Object3D();
  let n = 0;
  for (let i = 40; i < STREAM.length - 40 && n < 28; i += 11) {
    const f = streamFrame(i);
    const side = (n % 2 === 0 ? 1 : -1) * (1.4 + (i % 5) * 0.35);
    dummy.position.set(f.x + f.sx * side, WATER_Y + 0.04, f.z + f.sz * side);
    dummy.rotation.x = -Math.PI / 2;
    dummy.rotation.z = i * 0.2;
    const s = 0.7 + (i % 4) * 0.18;
    dummy.scale.set(s, s, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
    n += 1;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}
