import * as THREE from 'three';
import { LAMP_LAYER, registerLamp } from './shaders.js';
import { HOUSES } from './layout.js';

const windows = [];

export function createVillage(scene, terrain, textures) {
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wall,
    color: '#f4efe6',
    roughness: 0.92,
    metalness: 0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: '#8b847c',
    roughness: 1,
    metalness: 0,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: '#7b5436',
    roughness: 0.84,
    metalness: 0,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roof,
    color: '#3c4852',
    roughness: 0.68,
    metalness: 0.04,
  });
  roofMat.map.wrapS = THREE.RepeatWrapping;
  roofMat.map.wrapT = THREE.RepeatWrapping;

  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = { ...HOUSES[i], ...STYLES[HOUSES[i].name] };
    buildHouse(scene, terrain, textures, house, {
      wallMat, stoneMat, woodMat, roofMat,
    }, i);
  }

  return {
    update(env, seconds) {
      for (let i = 0; i < windows.length; i += 1) {
        const item = windows[i];
        const glow = env.lamps * (0.84 + 0.16 * Math.sin(seconds * 0.31 + item.phase));
        item.material.emissiveIntensity = glow * 4.4;
        item.material.color.copy(item.day).lerp(item.night, glow);
        item.light.intensity = glow * 18;
      }
    },
  };
}

const STYLES = {
  main: { wallH: 4.2, roofRise: 3.5, porch: true, windows: 'many', wall: '#f7f2e8', roof: '#2a333c' },
  wing: { wallH: 3.9, roofRise: 3.2, porch: true, windows: 'many', wall: '#f3eee4', roof: '#313b44' },
  annex: { wallH: 3.4, roofRise: 2.45, porch: false, windows: 'some', wall: '#efe6d8', roof: '#404a54' },
  south: { wallH: 3.6, roofRise: 2.6, porch: true, windows: 'some', wall: '#f6f1e6', roof: '#3e4a54' },
  west: { wallH: 3.5, roofRise: 2.5, porch: true, windows: 'some', wall: '#f4eee6', roof: '#38424c' },
  north: { wallH: 3.35, roofRise: 2.35, porch: false, windows: 'some', wall: '#f1eadf', roof: '#414b55' },
  store: { wallH: 2.9, roofRise: 2.1, porch: false, windows: 'few', wall: '#e9e2d6', roof: '#454f58' },
};

function buildHouse(scene, terrain, textures, house, mats, index) {
  const ground = terrain.sampleHeight(house.x, house.z);
  const group = new THREE.Group();
  group.position.set(house.x, ground, house.z);
  group.rotation.y = house.rot;

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(house.w + 0.5, 0.42, house.d + 0.5), mats.stoneMat);
  foundation.position.y = 0.21;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  group.add(foundation);

  const wall = mats.wallMat.clone();
  wall.color.set(house.wall);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(house.w, house.wallH, house.d), wall);
  walls.position.y = 0.42 + house.wallH / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  walls.layers.enable(LAMP_LAYER);
  group.add(walls);

  const roof = mats.roofMat.clone();
  roof.color.set(house.roof);
  roof.side = THREE.DoubleSide;
  const roofMesh = new THREE.Mesh(roofGeometry(house.w + 2.8, house.d + 2.6, house.roofRise, 0.95), roof);
  roofMesh.position.y = 0.42 + house.wallH - 0.05;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  const ridgeLen = Math.max(1.2, house.w - house.d * 0.35);
  const ridgeMat = roof.clone();
  ridgeMat.color.offsetHSL(0, 0, 0.06);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.22, 0.46), ridgeMat);
  ridge.position.y = 0.42 + house.wallH + house.roofRise * 0.92;
  ridge.castShadow = true;
  group.add(ridge);

  if (house.porch) {
    const porch = new THREE.Mesh(new THREE.BoxGeometry(house.w * 0.62, 0.14, 1.45), mats.woodMat);
    porch.position.set(0, 0.58, house.d / 2 + 0.55);
    porch.castShadow = true;
    porch.receiveShadow = true;
    group.add(porch);
  }

  const windowMat = new THREE.MeshStandardMaterial({
    map: textures.lattice,
    emissiveMap: textures.lattice,
    color: '#2b261f',
    emissive: '#ff8d3a',
    emissiveIntensity: 0,
    roughness: 0.45,
    metalness: 0,
  });
  const day = new THREE.Color('#2b261f');
  const night = new THREE.Color('#ffd3aa');
  addOpenings(group, house, windowMat, mats.woodMat);

  const light = new THREE.PointLight('#ffb36a', 0, 28, 2);
  light.position.set(0, house.wallH * 0.75, 0);
  light.layers.set(LAMP_LAYER);
  group.add(light);
  windows.push({ material: windowMat, light, phase: index * 1.3, day, night });

  registerLamp(house.x, ground + house.wallH * 0.7, house.z);
  scene.add(group);
}

function addOpenings(group, house, windowMat, woodMat) {
  const y = 0.42 + house.wallH * 0.58;
  const hw = house.w / 2;
  const hd = house.d / 2;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.25, 0.12), woodMat.clone());
  door.material.color.set('#7a3a30');
  door.position.set(0, 0.42 + 1.15, hd + 0.04);
  door.castShadow = true;
  group.add(door);

  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.05, 0.08), new THREE.MeshStandardMaterial({ color: '#a3453c', roughness: 0.7 }));
  accent.position.set(-0.82, 0.42 + 1.2, hd + 0.06);
  group.add(accent);

  const frontXs = house.windows === 'many'
    ? [-0.36, -0.18, 0.18, 0.36].map((t) => t * house.w)
    : house.windows === 'few' ? [] : [house.w * 0.28];
  for (const x of frontXs) putWindow(group, windowMat, x, y, hd + 0.03, 0, 1.25, 1.45);
  putWindow(group, windowMat, -hw * 0.2, y, -hd - 0.03, Math.PI, 1.15, 1.3);
  if (house.windows === 'many') putWindow(group, windowMat, hw * 0.28, y, -hd - 0.03, Math.PI, 1.15, 1.3);
  if (house.windows !== 'few') {
    putWindow(group, windowMat, hw + 0.03, y, 0, Math.PI / 2, 1.05, 1.2);
    putWindow(group, windowMat, -hw - 0.03, y, 0.2, -Math.PI / 2, 1.05, 1.2);
  } else {
    putWindow(group, windowMat, 0.4, y, hd + 0.03, 0, 0.85, 0.95);
  }
}

function putWindow(group, material, x, y, z, rotY, w, h) {
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08),
    new THREE.MeshStandardMaterial({ color: '#5c4030', roughness: 0.8 }),
  );
  frame.position.set(x, y, z);
  frame.rotation.y = rotY;
  group.add(frame);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  pane.position.set(x, y, z);
  pane.rotation.y = rotY;
  pane.translateZ(0.05);
  group.add(pane);
}

function roofGeometry(width, depth, rise, lift) {
  const segX = 22;
  const segZ = 14;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz <= segZ; iz += 1) {
    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX;
      const v = iz / segZ;
      const x = (u - 0.5) * width;
      const z = (v - 0.5) * depth;
      const edge = Math.max(Math.abs(u - 0.5) * 2, Math.abs(v - 0.5) * 2);
      let y = rise * (1 - edge ** 0.88);
      y += edge ** 2.5 * lift;
      positions.push(x, y, z);
      uvs.push(u * width * 0.48, v * depth * 0.72);
    }
  }
  for (let iz = 0; iz < segZ; iz += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      indices.push(a, c, b, b, c, c + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
