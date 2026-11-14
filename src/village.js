import * as THREE from 'three';
import { LAMP_LAYER, registerLamp } from './shaders.js';
import { HOUSES, PATHS } from './layout.js';
import { createTorii } from './shrines.js';

const windows = [];
const gateRed = new THREE.MeshStandardMaterial({ color: '#d24a3c', roughness: 0.58 });
const gateBlack = new THREE.MeshStandardMaterial({ color: '#1c1a18', roughness: 0.5 });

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
    const style = STYLES[HOUSES[i].style] || STYLES.house;
    const house = { ...style, ...HOUSES[i] };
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
  house: { wallH: 3.45, roofRise: 2.45, porch: true, windows: 'some', floors: 1 },
  tall: { wallH: 6.55, roofRise: 2.85, porch: true, windows: 'many', floors: 2 },
  high: { wallH: 9.35, roofRise: 2.65, porch: true, windows: 'many', floors: 3 },
  shop: { wallH: 3.25, roofRise: 2.15, porch: true, windows: 'few', floors: 1 },
  inn: { wallH: 6.4, roofRise: 2.75, porch: true, windows: 'many', floors: 2 },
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
  const roofW = house.w + 3.4;
  const roofD = house.d + 3.1;
  const roofBase = 0.42 + house.wallH - 0.02;
  const roofMesh = new THREE.Mesh(roofGeometry(roofW, roofD, house.roofRise, 0.46), roof);
  roofMesh.position.y = roofBase;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  const ridgeLen = ridgeSpan(roofW, roofD);
  const ridgeMat = roof.clone();
  ridgeMat.color.offsetHSL(0, 0, 0.08);
  const ridgeY = roofBase + house.roofRise + 0.08;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.14, 0.22), ridgeMat);
  ridge.position.y = ridgeY;
  ridge.castShadow = true;
  group.add(ridge);
  for (const end of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.36), ridgeMat);
    cap.position.set(end * ridgeLen * 0.5, ridgeY + 0.06, 0);
    cap.castShadow = true;
    group.add(cap);
  }

  if (house.porch) {
    const porch = new THREE.Mesh(new THREE.BoxGeometry(house.w * 0.62, 0.14, 1.45), mats.woodMat);
    porch.position.set(0, 0.58, house.d / 2 + 0.55);
    porch.castShadow = true;
    porch.receiveShadow = true;
    group.add(porch);
  }

  if (house.floors === 2) {
    const skirt = new THREE.Mesh(
      roofGeometry(house.w + 1.7, house.d + 1.55, 0.62, 0.16),
      roof,
    );
    skirt.position.y = 0.42 + house.wallH * 0.48;
    skirt.castShadow = true;
    group.add(skirt);
    const band = new THREE.Mesh(new THREE.BoxGeometry(house.w + 0.2, 0.16, house.d + 0.2), mats.woodMat);
    band.position.y = 0.42 + house.wallH * 0.5;
    group.add(band);
  }
  if (house.floors === 3) {
    for (const t of [0.33, 0.66]) {
      const skirt = new THREE.Mesh(
        roofGeometry(house.w + 1.7, house.d + 1.55, 0.5, 0.14),
        roof,
      );
      skirt.position.y = 0.42 + house.wallH * t;
      skirt.castShadow = true;
      group.add(skirt);
      const band = new THREE.Mesh(new THREE.BoxGeometry(house.w + 0.2, 0.14, house.d + 0.2), mats.woodMat);
      band.position.y = 0.42 + house.wallH * (t + 0.018);
      group.add(band);
    }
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

  if (house.shop || house.floors >= 2) registerLamp(house.x, ground + 0.5, house.z, 0.55);
  addYard(group, house, mats.woodMat);
  scene.add(group);
}

function addOpenings(group, house, windowMat, woodMat) {
  const lowerY = 0.42 + (house.floors === 3 ? house.wallH * 0.16 : house.floors === 2 ? house.wallH * 0.28 : house.wallH * 0.58);
  const upperY = 0.42 + (house.floors === 3 ? house.wallH * 0.46 : house.wallH * 0.74);
  const topY = 0.42 + house.wallH * 0.76;
  const hw = house.w / 2;
  const hd = house.d / 2;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.25, 0.12), woodMat.clone());
  door.material.color.set(house.shop ? '#6b3a28' : '#7a3a30');
  door.position.set(0, 0.42 + 1.15, hd + 0.04);
  door.castShadow = true;
  group.add(door);

  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.05, 0.08), new THREE.MeshStandardMaterial({ color: '#a3453c', roughness: 0.7 }));
  accent.position.set(-0.82, 0.42 + 1.2, hd + 0.06);
  group.add(accent);

  const frontXs = house.windows === 'many'
    ? [-0.34, 0.34].map((t) => t * house.w)
    : house.windows === 'few' ? [house.w * 0.36] : [house.w * 0.3];
  for (const x of frontXs) putWindow(group, windowMat, x, lowerY, hd + 0.03, 0, 1.15, 1.35);
  putWindow(group, windowMat, -hw * 0.15, lowerY, -hd - 0.03, Math.PI, 1.05, 1.2);
  if (house.windows === 'many') {
    putWindow(group, windowMat, hw * 0.28, lowerY, -hd - 0.03, Math.PI, 1.05, 1.2);
    putWindow(group, windowMat, hw + 0.03, lowerY, 0, Math.PI / 2, 1.0, 1.15);
    putWindow(group, windowMat, -hw - 0.03, lowerY, 0.2, -Math.PI / 2, 1.0, 1.15);
  }
  if (house.floors >= 2) {
    for (const x of [-0.28, 0, 0.28]) {
      putWindow(group, windowMat, x * house.w, upperY, hd + 0.03, 0, 1.05, 1.15);
    }
    putWindow(group, windowMat, 0, upperY, -hd - 0.03, Math.PI, 1.0, 1.1);
  }
  if (house.floors === 3) {
    for (const x of [-0.28, 0.28]) {
      putWindow(group, windowMat, x * house.w, topY, hd + 0.03, 0, 1.0, 1.05);
    }
    putWindow(group, windowMat, 0, topY, -hd - 0.03, Math.PI, 0.95, 1.0);
  }
  if (house.shop) addShopfront(group, house, woodMat);
}

function addShopfront(group, house, woodMat) {
  const hd = house.d / 2;
  const cloth = norenMaterial(house.shop);
  const color = new THREE.MeshStandardMaterial({ color: house.shop, roughness: 0.62, side: THREE.DoubleSide });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 0.12), woodMat);
  rail.position.set(0, 3.42, hd + 0.42);
  group.add(rail);
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 0.1), color);
  board.position.set(0, 3.12, hd + 0.2);
  board.castShadow = true;
  group.add(board);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.07, 1.55), color);
  awning.position.set(0, 2.95, hd + 1.2);
  awning.rotation.x = 0.55;
  awning.castShadow = true;
  group.add(awning);
  for (let i = 0; i < 3; i += 1) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.55), cloth);
    strip.position.set(-1.05 + i * 1.05, 1.85, hd + 1.7);
    group.add(strip);
  }
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.08), woodMat);
  pole.position.set(house.w * 0.46, 2.0, hd + 1.15);
  group.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 2.3), color.clone());
  flag.position.set(house.w * 0.46 + 0.42, 2.45, hd + 1.15);
  group.add(flag);
  const crateMat = woodMat.clone();
  crateMat.color.set('#8a6244');
  for (const [x, z] of [[house.w * 0.34, 0.85], [house.w * 0.34 + 0.62, 0.7]]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.5), crateMat);
    crate.position.set(x, 0.66, hd + z);
    crate.castShadow = true;
    group.add(crate);
  }
}

function norenMaterial(hex) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.fillStyle = hex;
  g.fillRect(0, 0, 64, 96);
  g.strokeStyle = 'rgba(255,248,236,0.45)';
  g.lineWidth = 3;
  g.strokeRect(5, 5, 54, 86);
  g.fillStyle = 'rgba(255,248,236,0.9)';
  g.beginPath();
  g.arc(32, 30, 9, 0, Math.PI * 2);
  g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: texture,
    color: '#ffffff',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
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

function ridgeSpan(width, depth) {
  const hx = width * 0.5;
  const hz = depth * 0.5;
  const hip = Math.min(hx, hz) * 0.62;
  return Math.max(0.8, (hx - hip) * 2);
}

function roofHeight(x, z, width, depth, rise, lift) {
  const hx = width * 0.5;
  const hz = depth * 0.5;
  const hip = Math.min(hx, hz) * 0.62;
  const ridge = Math.max(0.2, hx - hip);
  const ax = Math.abs(x);
  const az = Math.abs(z);
  let t;
  if (ax <= ridge) t = az / hz;
  else t = Math.max((ax - ridge) / (hx - ridge), az / hz);
  t = Math.min(1, Math.max(0, t));
  const flare = t * t * t * lift;
  return rise * (1 - t ** 0.94) + flare;
}

function roofGeometry(width, depth, rise, lift) {
  const segX = 22;
  const segZ = 16;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz <= segZ; iz += 1) {
    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX;
      const v = iz / segZ;
      const x = (u - 0.5) * width;
      const z = (v - 0.5) * depth;
      const y = roofHeight(x, z, width, depth, rise, lift);
      positions.push(x, y, z);
      uvs.push(u * width * 0.55, v * depth * 1.35);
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

function appendBox(positions, indices, sx, sy, sz, x, y, z) {
  const base = positions.length / 3;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const corners = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  for (let i = 0; i < corners.length; i += 1) {
    positions.push(corners[i][0] + x, corners[i][1] + y, corners[i][2] + z);
  }
  const faces = [
    [0, 1, 2, 0, 2, 3],
    [4, 6, 5, 4, 7, 6],
    [0, 4, 5, 0, 5, 1],
    [1, 5, 6, 1, 6, 2],
    [2, 6, 7, 2, 7, 3],
    [3, 7, 4, 3, 4, 0],
  ];
  for (let i = 0; i < faces.length; i += 1) {
    const f = faces[i];
    indices.push(base + f[0], base + f[1], base + f[2], base + f[3], base + f[4], base + f[5]);
  }
}

function appendOrientedBox(positions, indices, sx, sy, sz, x, y, z, yaw) {
  const base = positions.length / 3;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const corners = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  for (let i = 0; i < corners.length; i += 1) {
    const px = corners[i][0];
    const pz = corners[i][2];
    positions.push(px * c + pz * s + x, corners[i][1] + y, -px * s + pz * c + z);
  }
  const faces = [
    [0, 1, 2, 0, 2, 3],
    [4, 6, 5, 4, 7, 6],
    [0, 4, 5, 0, 5, 1],
    [1, 5, 6, 1, 6, 2],
    [2, 6, 7, 2, 7, 3],
    [3, 7, 4, 3, 4, 0],
  ];
  for (let i = 0; i < faces.length; i += 1) {
    const f = faces[i];
    indices.push(base + f[0], base + f[1], base + f[2], base + f[3], base + f[4], base + f[5]);
  }
}

function pointAlongFence(points, dist) {
  let left = dist;
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = points[i + 1][0] - points[i][0];
    const dz = points[i + 1][1] - points[i][1];
    const len = Math.hypot(dx, dz);
    if (left <= len || i === points.length - 2) {
      const t = len < 1e-6 ? 0 : Math.min(1, left / len);
      return {
        x: points[i][0] + dx * t,
        z: points[i][1] + dz * t,
        ux: dx / (len || 1),
        uz: dz / (len || 1),
      };
    }
    left -= len;
  }
  const last = points[points.length - 1];
  return { x: last[0], z: last[1], ux: 0, uz: 1 };
}

function addFenceChain(positions, indices, points) {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    total += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
  }
  if (total < 0.4) return;
  for (let d = 0; d < total - 0.25; d += 1.45) {
    const p = pointAlongFence(points, d);
    appendBox(positions, indices, 0.1, 1.22, 0.1, p.x, 0.61, p.z);
  }
  const end = pointAlongFence(points, total);
  appendBox(positions, indices, 0.1, 1.22, 0.1, end.x, 0.61, end.z);
  for (let d = 0.08; d < total; d += 0.16) {
    const p = pointAlongFence(points, d);
    appendOrientedBox(positions, indices, 0.035, 0.96, 0.07, p.x, 0.56, p.z, Math.atan2(p.ux, p.uz));
  }
  let i = 0;
  while (i < points.length - 1) {
    let j = i + 1;
    const dx0 = points[j][0] - points[i][0];
    const dz0 = points[j][1] - points[i][1];
    const len0 = Math.hypot(dx0, dz0) || 1;
    const ux = dx0 / len0;
    const uz = dz0 / len0;
    while (j < points.length - 1) {
      const dx = points[j + 1][0] - points[j][0];
      const dz = points[j + 1][1] - points[j][1];
      const len = Math.hypot(dx, dz) || 1;
      if (Math.abs((dx / len) * uz - (dz / len) * ux) > 0.08) break;
      j += 1;
    }
    const x0 = points[i][0];
    const z0 = points[i][1];
    const x1 = points[j][0];
    const z1 = points[j][1];
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length >= 0.08) {
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const draw = length < 0.6 ? length + 0.06 : length;
      appendOrientedBox(positions, indices, 0.05, 0.045, draw, (x0 + x1) / 2, 1.08, (z0 + z1) / 2, yaw);
      appendOrientedBox(positions, indices, 0.05, 0.04, draw, (x0 + x1) / 2, 0.58, (z0 + z1) / 2, yaw);
    }
    i = j;
  }
}

const ROAD_CLEAR = 2.6;
const WALK_CLEAR = 1.12;

let yardPlan = null;

export function planYards() {
  if (yardPlan) return yardPlan;
  const plan = new Map();
  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const hd = house.d / 2;
    const reach = Math.hypot(house.faceX - house.x, house.faceZ - house.z);
    plan.set(house.name, {
      side: house.w / 2 + 2.15,
      gateZ: reach - 2.7,
      backZ: -(hd + 2.05),
      minSide: house.w / 2 + 1.85,
      minGate: hd + 1.9,
      gap: house.shop ? 1.2 : 1.05,
    });
  }
  for (let iter = 0; iter < 60; iter += 1) {
    let changed = false;
    for (let i = 0; i < HOUSES.length; i += 1) {
      const house = HOUSES[i];
      const bounds = plan.get(house.name);
      const bad = yardViolations(house, bounds, plan);
      if (!bad.length) continue;
      const front = bad.some((hit) => hit.lz > bounds.gateZ - 0.9);
      if (front && bounds.gateZ > bounds.minGate + 0.05) {
        bounds.gateZ = Math.max(bounds.minGate, bounds.gateZ - 0.45);
        changed = true;
      } else if (bounds.side > bounds.minSide + 0.05) {
        bounds.side = Math.max(bounds.minSide, bounds.side - 0.28);
        changed = true;
      } else if (bounds.gateZ > bounds.minGate + 0.05) {
        bounds.gateZ = Math.max(bounds.minGate, bounds.gateZ - 0.45);
        changed = true;
      }
    }
    if (!changed) break;
  }
  yardPlan = plan;
  return plan;
}

function yardViolations(house, bounds, plan) {
  const hits = [];
  const edges = yardEdges(bounds);
  for (let e = 0; e < edges.length; e += 1) {
    const edge = edges[e];
    const length = Math.hypot(edge[2] - edge[0], edge[3] - edge[1]);
    const steps = Math.max(2, Math.ceil(length / 0.7));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const lx = edge[0] + (edge[2] - edge[0]) * t;
      const lz = edge[1] + (edge[3] - edge[1]) * t;
      const point = yardWorld(house, lx, lz);
      if (!fencePointOk(house, point.x, point.z, plan)) hits.push({ lx, lz });
    }
  }
  return hits;
}

function yardEdges(bounds) {
  return [
    [-bounds.side, bounds.backZ, -bounds.side, bounds.gateZ],
    [bounds.side, bounds.backZ, bounds.side, bounds.gateZ],
    [-bounds.side, bounds.backZ, bounds.side, bounds.backZ],
    [-bounds.side, bounds.gateZ, -bounds.gap, bounds.gateZ],
    [bounds.gap, bounds.gateZ, bounds.side, bounds.gateZ],
  ];
}

function fencePointOk(house, x, z, plan) {
  if (distanceToPaths(x, z) < ROAD_CLEAR) return false;
  if (distanceToOtherWalks(house, x, z) < WALK_CLEAR) return false;
  for (let i = 0; i < HOUSES.length; i += 1) {
    const other = HOUSES[i];
    if (other.name === house.name) continue;
    const local = yardLocal(other, x, z);
    const bounds = plan.get(other.name);
    if (Math.abs(local.x) < bounds.side + 0.4
      && local.z > bounds.backZ - 0.4
      && local.z < bounds.gateZ + 0.4) return false;
  }
  return true;
}

function distanceToPaths(x, z) {
  let best = Infinity;
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      best = Math.min(best, pointSegmentDistance(x, z, path[i].x, path[i].z, path[i + 1].x, path[i + 1].z));
    }
  }
  return best;
}

function distanceToOtherWalks(house, x, z) {
  let best = Infinity;
  for (let i = 0; i < HOUSES.length; i += 1) {
    const other = HOUSES[i];
    if (other.name === house.name) continue;
    const dx = other.faceX - other.x;
    const dz = other.faceZ - other.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const door = other.d / 2 + 0.4;
    const street = Math.max(door + 0.8, len - 1.9);
    best = Math.min(best, pointSegmentDistance(
      x,
      z,
      other.x + ux * door,
      other.z + uz * door,
      other.x + ux * street,
      other.z + uz * street,
    ));
  }
  return best;
}

function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const rx = bx - ax;
  const rz = bz - az;
  const len2 = rx * rx + rz * rz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * rx + (pz - az) * rz) / len2));
  return Math.hypot(ax + rx * t - px, az + rz * t - pz);
}

function yardWorld(house, lx, lz) {
  const rot = house.rot;
  return {
    x: house.x + lx * Math.cos(rot) + lz * Math.sin(rot),
    z: house.z - lx * Math.sin(rot) + lz * Math.cos(rot),
  };
}

function yardLocal(house, x, z) {
  const dx = x - house.x;
  const dz = z - house.z;
  const rot = house.rot;
  return {
    x: dx * Math.cos(rot) - dz * Math.sin(rot),
    z: dx * Math.sin(rot) + dz * Math.cos(rot),
  };
}

function linePoints(x0, z0, x1, z1, step) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(length / step));
  const points = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    points.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
  }
  return points;
}

function arcPoints(cx, cz, radius, a0, a1, step) {
  const sweep = a1 - a0;
  const n = Math.max(5, Math.ceil(Math.abs(sweep) * radius / step));
  const points = [];
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + sweep * (i / n);
    points.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
  }
  return points;
}

function joinFence(parts) {
  const points = [];
  for (let p = 0; p < parts.length; p += 1) {
    const part = parts[p];
    for (let i = 0; i < part.length; i += 1) {
      if (points.length && i === 0) continue;
      points.push(part[i]);
    }
  }
  return points;
}

function yardOutline(bounds) {
  const { side, backZ, gateZ, gap } = bounds;
  const radius = Math.min(2.15, (side - gap) * 0.46, (gateZ - backZ) * 0.3);
  if (radius < 0.55) {
    return joinFence([
      linePoints(-gap, gateZ, -side, gateZ, 0.22),
      linePoints(-side, gateZ, -side, backZ, 0.22),
      linePoints(-side, backZ, side, backZ, 0.22),
      linePoints(side, backZ, side, gateZ, 0.22),
      linePoints(side, gateZ, gap, gateZ, 0.22),
    ]);
  }
  return joinFence([
    linePoints(-gap, gateZ, -side + radius, gateZ, 0.22),
    arcPoints(-side + radius, gateZ - radius, radius, Math.PI / 2, Math.PI, 0.22),
    linePoints(-side, gateZ - radius, -side, backZ + radius, 0.22),
    arcPoints(-side + radius, backZ + radius, radius, Math.PI, Math.PI * 1.5, 0.22),
    linePoints(-side + radius, backZ, side - radius, backZ, 0.22),
    arcPoints(side - radius, backZ + radius, radius, -Math.PI / 2, 0, 0.22),
    linePoints(side, backZ + radius, side, gateZ - radius, 0.22),
    arcPoints(side - radius, gateZ - radius, radius, 0, Math.PI / 2, 0.22),
    linePoints(side - radius, gateZ, gap, gateZ, 0.22),
  ]);
}

function emitClippedFence(positions, indices, house, points, plan) {
  let run = [];
  const flush = () => {
    if (run.length >= 2) addFenceChain(positions, indices, run);
    run = [];
  };
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const world = yardWorld(house, point[0], point[1]);
    if (fencePointOk(house, world.x, world.z, plan)) run.push(point);
    else flush();
  }
  flush();
}

function addYard(group, house, woodMat) {
  const plan = planYards();
  const bounds = plan.get(house.name);
  if (!bounds || bounds.gateZ < house.d / 2 + 1.6) return;
  const positions = [];
  const indices = [];
  emitClippedFence(positions, indices, house, yardOutline(bounds), plan);
  const gateL = yardWorld(house, -bounds.gap, bounds.gateZ);
  const gateR = yardWorld(house, bounds.gap, bounds.gateZ);
  if (fencePointOk(house, gateL.x, gateL.z, plan) && fencePointOk(house, gateR.x, gateR.z, plan)) {
    const torii = createTorii(gateRed, gateBlack, bounds.gap, 2.55);
    torii.position.set(0, 0, bounds.gateZ);
    group.add(torii);
  }
  if (positions.length >= 9) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const wood = woodMat.clone();
    wood.color.set('#e4d0b4');
    const mesh = new THREE.Mesh(geometry, wood);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
