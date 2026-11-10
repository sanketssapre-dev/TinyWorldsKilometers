import * as THREE from 'three';
import { LAMP_LAYER, registerLamp } from './shaders.js';
import { BRIDGE, PATHS, WATER_Y, distToStream } from './layout.js';

const lanterns = [];

export function createProps(scene, terrain, textures) {
  buildBridge(scene, terrain);
  buildLanterns(scene, terrain, textures);
  buildRocks(scene, terrain);
  buildYardFence(scene, terrain);
  return {
    update(env, seconds) {
      for (let i = 0; i < lanterns.length; i += 1) {
        const lantern = lanterns[i];
        const glow = env.lamps * (0.8 + 0.2 * Math.sin(seconds * 0.6 + lantern.phase));
        lantern.light.intensity = glow * (lantern.bright ? 14 : 0);
        lantern.pane.material.emissiveIntensity = glow * 3.2;
        lantern.sprite.material.opacity = glow * 0.8;
        lantern.sprite.visible = glow > 0.04;
      }
    },
  };
}

function buildBridge(scene, terrain) {
  const wood = new THREE.MeshStandardMaterial({ color: '#8d6946', roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: '#6d5034', roughness: 0.86 });
  const group = new THREE.Group();
  const y = Math.max(WATER_Y + 0.7, terrain.sampleHeight(BRIDGE.x, BRIDGE.z) + 0.4);
  group.position.set(BRIDGE.x, y, BRIDGE.z);
  const angle = Math.atan2(BRIDGE.side.x, BRIDGE.side.z);
  group.rotation.y = angle;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.width, 0.16, BRIDGE.length), wood);
  deck.castShadow = true;
  deck.receiveShadow = true;
  deck.layers.enable(LAMP_LAYER);
  group.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, BRIDGE.length), dark);
    rail.position.set(side * (BRIDGE.width / 2 - 0.08), 0.72, 0);
    rail.castShadow = true;
    group.add(rail);
    const posts = 6;
    for (let i = 0; i < posts; i += 1) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), dark);
      post.position.set(side * (BRIDGE.width / 2 - 0.08), 0.4, -BRIDGE.length / 2 + (i * BRIDGE.length) / (posts - 1));
      post.castShadow = true;
      group.add(post);
    }
  }
  scene.add(group);
}

function buildLanterns(scene, terrain, textures) {
  const stone = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: '#8a847c',
    roughness: 1,
  });
  const paneMat = new THREE.MeshStandardMaterial({
    color: '#ffcc8a',
    emissive: '#ff9a3c',
    emissiveIntensity: 0,
    roughness: 0.4,
  });
  let index = 0;
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      const a = path[i];
      const b = path[i + 1];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.round(length / 34));
      for (let s = 1; s <= steps; s += 1) {
        const t = s / (steps + 0.2);
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        if (distToStream(x, z) < 8) continue;
        const side = index % 2 === 0 ? 1 : -1;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = x + (-dz / len) * side * 2.4;
        const pz = z + (dx / len) * side * 2.4;
        placeLantern(scene, terrain, stone, paneMat, textures, px, pz, index);
        index += 1;
      }
    }
  }
}

function placeLantern(scene, terrain, stone, paneMat, textures, x, z, index) {
  const y = terrain.sampleHeight(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.scale.setScalar(1.7);

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.72), stone);
  base.position.y = 0.14;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.15, 6), stone);
  post.position.y = 0.82;
  post.castShadow = true;
  group.add(post);

  const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), stone);
  chamber.position.y = 1.55;
  chamber.castShadow = true;
  group.add(chamber);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.32, 4), stone);
  cap.position.y = 1.92;
  cap.rotation.y = Math.PI / 4;
  cap.castShadow = true;
  group.add(cap);

  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), paneMat.clone());
  pane.position.y = 1.55;
  group.add(pane);

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textures.glow,
    color: '#ffb15a',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0,
  }));
  sprite.position.y = 1.55;
  sprite.scale.set(3.2, 3.2, 1);
  group.add(sprite);

  const light = new THREE.PointLight('#ffaa66', 0, 16, 2);
  light.position.y = 1.55;
  light.layers.set(LAMP_LAYER);
  const bright = index % 3 === 0;
  if (bright) group.add(light);
  if (lanterns.length < 8) registerLamp(x, y + 2.6, z);

  lanterns.push({ light, pane, sprite, phase: index * 0.7, bright });
  scene.add(group);
}

function buildRocks(scene, terrain) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, 48);
  const dummy = new THREE.Object3D();
  let n = 0;
  const seeds = [
    [-120, 40], [-200, 140], [-80, 300], [-40, -200], [40, 80], [90, 210], [-230, -20], [20, -80],
  ];
  for (let i = 0; i < seeds.length && n < 48; i += 1) {
    for (let k = 0; k < 4; k += 1) {
      const x = seeds[i][0] + Math.sin(i * 3 + k) * 3.5;
      const z = seeds[i][1] + Math.cos(i * 2 + k) * 2.8;
      const y = terrain.sampleHeight(x, z);
      dummy.position.set(x, y + 0.15, z);
      dummy.rotation.set(k, i, k * 0.2);
      const s = 0.35 + (k % 3) * 0.28;
      dummy.scale.set(s * 1.3, s * 0.7, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      n += 1;
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildYardFence(scene, terrain) {
  const y = terrain.sampleHeight(250, 250);
  const wood = new THREE.MeshStandardMaterial({ color: '#8d6848', roughness: 0.88 });
  const group = new THREE.Group();
  group.position.set(150, y, 150);
  group.rotation.y = 0.4;
  for (let i = 0; i < 7; i += 1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), wood);
    post.position.set(-4.2 + i * 1.4, 0.45, 0);
    post.castShadow = true;
    group.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.08), wood);
  rail.position.y = 0.7;
  group.add(rail);
  const rail2 = rail.clone();
  rail2.position.y = 0.38;
  group.add(rail2);
  scene.add(group);
}
