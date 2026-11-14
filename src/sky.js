import * as THREE from 'three';

const VERT = /* glsl */ `
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform float uSunGlow;
uniform float uMoonGlow;
uniform float uStars;
uniform float uTime;
uniform float uSunset;
uniform mat4 uInvProj;
uniform mat4 uInvView;
uniform vec2 uResolution;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.05 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 ndc = vec2(gl_FragCoord.x / uResolution.x, gl_FragCoord.y / uResolution.y) * 2.0 - 1.0;
  vec4 viewH = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(mat3(uInvView) * (viewH.xyz / viewH.w));
  float h = clamp(dir.y * 0.85 + 0.08, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.72));

  float sun = max(dot(dir, normalize(uSunDir)), 0.0);
  col += uSunColor * pow(sun, 4.0) * uSunGlow * 0.55;
  col += uSunColor * pow(sun, 48.0) * uSunGlow;

  float moon = max(dot(dir, normalize(uMoonDir)), 0.0);
  col += vec3(0.62, 0.72, 0.95) * pow(moon, 5.0) * uMoonGlow;
  col += vec3(0.85, 0.9, 1.0) * pow(moon, 90.0) * uMoonGlow * 0.35;

  float cloudCover = (0.18 + 0.2 * (1.0 - uStars)) * (1.0 - uStars);
  if (cloudCover > 0.001) {
    vec2 cloudUv = dir.xz / max(dir.y + 0.35, 0.25);
    float clouds = fbm(cloudUv * 1.6 + vec2(uTime * 0.004, -uTime * 0.002));
    float cloud = smoothstep(0.52, 0.78, clouds);
    vec3 cloudColor = mix(uHorizon, vec3(1.0), 0.35);
    col = mix(col, cloudColor, cloud * cloudCover * smoothstep(-0.02, 0.25, dir.y));
  }

  vec3 grid = dir * 420.0;
  vec3 cell = floor(grid);
  vec2 cellUv = fract(grid.xy) - 0.5;
  float n = hash(cell.xy + cell.z * 3.1);
  float star = step(0.988, n) * smoothstep(0.16, 0.0, length(cellUv));
  star *= pow(max(dir.y, 0.0), 0.35);
  float tw = 0.65 + 0.35 * sin(uTime * 1.3 + n * 40.0);
  col += vec3(0.85, 0.9, 1.0) * star * tw * uStars;

  col = mix(col, mix(uHorizon, vec3(0.95, 0.62, 0.48), 0.45), uSunset * pow(1.0 - h, 1.4) * 0.35);
  col += (hash(gl_FragCoord.xy) - 0.5) * (1.0 + uStars * 2.0) / 255.0;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function createSky(scene, camera) {
  const uniforms = {
    uZenith: { value: new THREE.Color('#b7ccc8') },
    uHorizon: { value: new THREE.Color('#e4eee6') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color('#fff2d0') },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunGlow: { value: 0.4 },
    uMoonGlow: { value: 0 },
    uStars: { value: 0 },
    uTime: { value: 0 },
    uSunset: { value: 0 },
    uInvProj: { value: new THREE.Matrix4() },
    uInvView: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1, 1) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6200, 160, 96), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);

  return {
    update(env, width, height) {
      uniforms.uZenith.value.copy(env.zenith);
      uniforms.uHorizon.value.copy(env.horizon);
      uniforms.uSunDir.value.copy(env.sunDir);
      uniforms.uSunColor.value.copy(env.sunColor);
      uniforms.uMoonDir.value.copy(env.moonDir);
      uniforms.uSunGlow.value = env.sunGlow;
      uniforms.uMoonGlow.value = env.moonGlow;
      uniforms.uStars.value = env.stars;
      uniforms.uSunset.value = env.sunset;
      uniforms.uTime.value = env.seconds;
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uInvView.value.copy(camera.matrixWorld);
      uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
    },
  };
}
