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
import { createVegetation } from './vegetation.js';
import { createProps } from './props.js';
import { createShrines } from './shrines.js';
import { createVillagers } from './villagers.js';
import { createPatrol } from './patrol.js';
import { createPerimeter } from './perimeter.js';
import { updateLitMaterials } from './shaders.js';
import { HOUSES } from './layout.js';

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
let shadowAt = 1;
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
const sky = createSky(scene, camera);
const celestial = createCelestial(scene, textures);
const terrain = createTerrain(scene, HOUSES);
const water = createWater(scene, terrain);
const village = createVillage(scene, terrain, textures);
createVegetation(scene, terrain, textures);
const props = createProps(scene, terrain, textures);
const shrines = createShrines(scene, terrain, textures);
const villagers = createVillagers(scene, terrain);
const patrol = createPatrol(scene, terrain);
const digiwall = new URLSearchParams(window.location.search).has('digiwall');
const perimeter = digiwall ? createPerimeter(scene, terrain) : null;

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
  sky.update(env, renderer.domElement.width, renderer.domElement.height);
  terrain.washSnow(env.night);
  updateLitMaterials(env);
  village.update(env, env.seconds);
  props.update(env, env.seconds);
  shrines.update(env);
  villagers.update(dt, time.hours);
  patrol.update(dt);
  if (perimeter) perimeter.update(env.seconds);
  water.update(env);
  scene.fog.color.copy(env.fog);
  scene.fog.density = env.fogDensity;
  renderer.toneMappingExposure = env.exposure;
  renderer.setClearColor(env.horizon);
  const steering = input.left || input.right || input.up || input.down || input.zoomIn || input.zoomOut;
  shadowAt += dt;
  if (!steering && shadowAt > 0.4) {
    shadowAt = 0;
    renderer.shadowMap.needsUpdate = true;
  }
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

function restStatic(root) {
  root.traverse((obj) => {
    if (obj.userData.moves) return;
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });
}
restStatic(scene);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  paint(dt);
}
paint(0);
requestAnimationFrame(frame);
