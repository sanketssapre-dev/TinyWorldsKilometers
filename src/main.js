import * as THREE from 'three';
import { createClock } from './clock.js';
import { createInput } from './input.js';
import { createCameraRig } from './camera.js';
import { createTextures } from './textures.js';
import { createSky } from './sky.js';
import { createCelestial } from './celestial.js';
import { createTerrain } from './terrain.js';
import { createWater } from './water.js';
import { createVillage } from './village.js';
import { createFields } from './fields.js';
import { createVegetation } from './vegetation.js';
import { createProps } from './props.js';
import { createFireflies } from './fireflies.js';
import { updateLitMaterials } from './shaders.js';
import { FIELDS, HOUSES } from './layout.js';

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor('#d5e4da');
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#e7f0e6', 0.00048);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 9000);
camera.layers.enable(1);
const clock = createClock();
const input = createInput();
const rig = createCameraRig(camera);
const textures = createTextures();
const sky = createSky(scene);
const celestial = createCelestial(scene, textures);
const terrain = createTerrain(scene, HOUSES, FIELDS);
const water = createWater(scene);
const village = createVillage(scene, terrain, textures);
createFields(scene, terrain);
const vegetation = createVegetation(scene, terrain, textures);
const props = createProps(scene, terrain, textures);
const fireflies = createFireflies(scene, vegetation.habitats);

function fit() {
  const width = window.innerWidth || document.documentElement.clientWidth;
  const height = window.innerHeight || document.documentElement.clientHeight;
  if (width < 2 || height < 2) return false;
  const ratio = renderer.getPixelRatio();
  const same = renderer.domElement.width === Math.floor(width * ratio)
    && renderer.domElement.height === Math.floor(height * ratio);
  if (!same) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  return true;
}

function paint(dt) {
  if (!fit()) return;
  const time = clock.now();
  const env = celestial.update(time);
  env.seconds = performance.now() / 1000;
  rig.update(dt, input);
  sky.update(env);
  updateLitMaterials(env);
  village.update(env, env.seconds);
  props.update(env, env.seconds);
  water.update(env);
  fireflies.update(env.seconds, env);
  scene.fog.color.copy(env.fog);
  scene.fog.density = env.fogDensity;
  renderer.toneMappingExposure = env.exposure;
  renderer.setClearColor(env.horizon);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => paint(0));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') paint(0);
});
if (typeof ResizeObserver !== 'undefined') {
  const observer = new ResizeObserver(() => paint(0));
  observer.observe(document.documentElement);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  paint(dt);
}
paint(0);
requestAnimationFrame(frame);
