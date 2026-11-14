import * as THREE from 'three';
import { smoothstep } from './noise.js';

const DAY_ZENITH = new THREE.Color('#b9d0cb');
const DAY_HORIZON = new THREE.Color('#e7f0e6');
const NIGHT_ZENITH = new THREE.Color('#141b30');
const NIGHT_HORIZON = new THREE.Color('#314864');
const SET_ZENITH = new THREE.Color('#45506e');
const SET_HORIZON = new THREE.Color('#e7a184');
const AFTER_ZENITH = new THREE.Color('#b7a48c');
const AFTER_HORIZON = new THREE.Color('#efc29a');
const DAY_GROUND = new THREE.Color('#7d8b58');
const NIGHT_GROUND = new THREE.Color('#1c2a22');
const DAY_AMBIENT = new THREE.Color('#fff8ee');
const NIGHT_AMBIENT = new THREE.Color('#8ea4c8');
const SUN_NOON = new THREE.Color('#fff4d8');
const SUN_SET = new THREE.Color('#ffb07a');
const MOON_COL = new THREE.Color('#d5def8');

export function createCelestial(scene, textures) {
  const hemi = new THREE.HemisphereLight('#dbe8df', '#6d7848', 0.72);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight('#ffffff', 0.18);
  scene.add(ambient);

  const key = new THREE.DirectionalLight('#fff2d4', 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 20;
  key.shadow.camera.far = 2200;
  key.shadow.camera.left = -620;
  key.shadow.camera.right = 620;
  key.shadow.camera.top = 620;
  key.shadow.camera.bottom = -620;
  key.shadow.bias = -0.00035;
  key.shadow.normalBias = 0.18;
  key.shadow.radius = 2.5;
  key.shadow.camera.updateProjectionMatrix();
  key.userData.moves = true;
  scene.add(key);
  scene.add(key.target);

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(62, 32, 24),
    new THREE.MeshBasicMaterial({ color: '#fff6dd', toneMapped: false }),
  );
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textures.glow,
    color: '#ffe2a8',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }));
  sunGlow.scale.set(780, 780, 1);
  sun.add(sunGlow);
  sun.userData.moves = true;
  scene.add(sun);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(48, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: textures.moon },
        uSunDir: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        varying vec3 vNormalW;
        varying vec2 vUv;
        void main() {
          vec3 albedo = texture2D(uMap, vUv).rgb;
          float ndl = dot(normalize(vNormalW), normalize(uSunDir));
          float lit = clamp(ndl * 0.92 + 0.08, 0.0, 1.0);
          vec3 col = albedo * mix(vec3(0.16, 0.18, 0.24), vec3(1.05, 1.0, 0.92), lit);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textures.glow,
    color: '#d7e4ff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.55,
  }));
  moonGlow.scale.set(340, 340, 1);
  moon.add(moonGlow);
  moon.renderOrder = 2;
  moon.userData.moves = true;
  scene.add(moon);

  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3();
  const zenith = new THREE.Color();
  const horizon = new THREE.Color();
  const sunColor = new THREE.Color();
  const scratchA = new THREE.Color();
  const scratchB = new THREE.Color();

  function bodyDirection(t, target) {
    const elev = Math.sin(t);
    const y = elev * 0.9;
    const radial = Math.sqrt(Math.max(0.0001, 1 - y * y));
    target.set(Math.cos(t) * radial, y, Math.sin(t) * radial).normalize();
  }

  function update(time) {
    const sunHours = ((time.hours % 24) + 24) % 24;
    const moonCycle = 24.84;
    const moonHours = ((time.absoluteHours % moonCycle) + moonCycle) % moonCycle;
    const sunT = ((sunHours - 6) / 24) * Math.PI * 2;
    const moonT = ((moonHours - 6) / moonCycle) * Math.PI * 2 + Math.PI;
    bodyDirection(sunT, sunDir);
    bodyDirection(moonT, moonDir);

    const phase = Math.pow(Math.max(0, -sunDir.dot(moonDir)), 0.55);
    const day = smoothstep(-0.08, 0.42, sunDir.y);
    const night = smoothstep(0.02, -0.42, sunDir.y);
    const above = smoothstep(-0.02, 0.1, sunDir.y);
    const afternoon = smoothstep(0.78, 0.16, sunDir.y) * above;
    const sunset = Math.exp(-((sunDir.y - 0.02) ** 2) / 0.05);
    const lamps = smoothstep(0.2, -0.16, sunDir.y);

    zenith.copy(NIGHT_ZENITH).lerp(DAY_ZENITH, day);
    zenith.lerp(AFTER_ZENITH, afternoon * 0.55);
    scratchA.copy(SET_ZENITH);
    zenith.lerp(scratchA, sunset * 0.82);
    horizon.copy(NIGHT_HORIZON).lerp(DAY_HORIZON, day);
    horizon.lerp(AFTER_HORIZON, afternoon * 0.72);
    horizon.lerp(SET_HORIZON, sunset * 0.92);

    sunColor.copy(SUN_NOON).lerp(SUN_SET, smoothstep(0.72, -0.04, sunDir.y));
    const sunIntensity = smoothstep(-0.08, 0.34, sunDir.y) * (2.2 + sunset * 0.5);
    const moonIntensity = smoothstep(-0.06, 0.22, moonDir.y) * (0.18 + phase * 0.72) * (0.35 + night * 0.85);

    const useMoon = moonDir.y > sunDir.y && sunDir.y < 0.06;
    const keyDir = useMoon ? moonDir : sunDir;
    key.position.copy(keyDir).multiplyScalar(980);
    key.target.position.set(0, 0, 0);
    key.intensity = useMoon ? moonIntensity * 1.4 : sunIntensity;
    key.color.copy(useMoon ? MOON_COL : sunColor);

    hemi.color.copy(horizon);
    hemi.groundColor.copy(DAY_GROUND).lerp(NIGHT_GROUND, night);
    hemi.intensity = 0.2 + day * 0.5 - night * 0.08;
    ambient.color.copy(DAY_AMBIENT).lerp(NIGHT_AMBIENT, night);
    ambient.intensity = 0.07 + day * 0.08 + night * 0.04;

    const sunDist = 4700;
    sun.position.copy(sunDir).multiplyScalar(sunDist);
    sun.visible = sunDir.y > -0.08;
    sun.material.color.copy(sunColor);
    sunGlow.material.opacity = smoothstep(-0.08, 0.12, sunDir.y) * (0.35 + sunset * 0.6);
    sunGlow.material.color.copy(sunColor);

    moon.position.copy(moonDir).multiplyScalar(4300);
    moon.visible = moonDir.y > -0.05;
    moon.material.uniforms.uSunDir.value.copy(sunDir);
    const moonFade = smoothstep(-0.05, 0.08, moonDir.y) * (1 - day * 0.35);
    moonGlow.material.opacity = 0.25 + night * 0.45 * phase;
    moon.scale.setScalar(0.92 + phase * 0.12);

    return {
      sunDir,
      moonDir,
      sunColor,
      moonColor: MOON_COL,
      sunIntensity: sunIntensity * 0.34,
      moonIntensity: moonIntensity * 0.85,
      ambient: scratchB.copy(ambient.color).multiplyScalar(0.22 + night * 0.18),
      skyFill: horizon,
      groundFill: hemi.groundColor,
      fill: 0.16 + day * 0.06,
      night,
      lamps,
      sunset,
      zenith,
      horizon,
      fog: horizon,
      fogDensity: 0.00048 + night * 0.00008 + sunset * 0.00004,
      exposure: 0.98 + day * 0.06 + sunset * 0.05 - night * 0.28,
      sunGlow: (0.25 + sunset * 0.9) * smoothstep(-0.1, 0.2, sunDir.y),
      moonGlow: moonFade * (0.25 + night * 0.9),
      stars: night * (1 - sunset * 0.5),
      phase,
    };
  }

  return { update, key };
}
