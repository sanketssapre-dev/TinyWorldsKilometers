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

const loader = document.querySelector('#loader');
const statusLine = document.querySelector('#loader-status');
const errorBox = document.querySelector('#error');

function say(text) {
  if (statusLine) statusLine.textContent = text;
}

function afterPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function showError(err) {
  loader?.setAttribute('hidden', '');
  if (errorBox) {
    errorBox.hidden = false;
    errorBox.textContent = 'The village failed to awaken.\n' + (err instanceof Error ? err.message : String(err));
  }
  console.error(err);
}

let renderer;
let scene;
let camera;
let clock;
let input;
let rig;
let sky;
let celestial;
let terrain;
let water;
let village;
let props;
let shrines;
let villagers;
let patrol;
let perimeter;
let shadowAt = 1;

awaken().catch(showError);

async function awaken() {
  say('The meadow wakes');
  await afterPaint();

  renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor('#d5e4da');
document.body.prepend(renderer.domElement);

scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#e7f0e6', 0.00048);

camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 9000);
camera.layers.enable(1);
clock = createClock();
input = createInput();
rig = createCameraRig(camera);
const textures = createTextures();

say('The sky takes its colour');
await afterPaint();
sky = createSky(scene, camera);
celestial = createCelestial(scene, textures);

say('The ground is laid toward Fuji');
await afterPaint();
terrain = createTerrain(scene, HOUSES);

say('The stream finds its banks');
await afterPaint();
water = createWater(scene, terrain);

say('The houses rise');
await afterPaint();
village = createVillage(scene, terrain, textures);

say('Sakura take their places');
await afterPaint();
createVegetation(scene, terrain, textures);

say('Lanes and lanterns are set');
await afterPaint();
props = createProps(scene, terrain, textures);

say('The shrines are raised');
await afterPaint();
shrines = createShrines(scene, terrain, textures);

say('People step into the streets');
await afterPaint();
villagers = createVillagers(scene, terrain);

say('Horses take the patrol');
await afterPaint();
patrol = createPatrol(scene, terrain);
perimeter = new URLSearchParams(window.location.search).has('digiwall')
  ? createPerimeter(scene, terrain)
  : null;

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

say('The first light settles');
await afterPaint();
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

if (loader) {
  loader.classList.add('leaving');
  const dismiss = () => loader.setAttribute('hidden', '');
  loader.addEventListener('transitionend', dismiss, { once: true });
  window.setTimeout(dismiss, 900);
}
}
