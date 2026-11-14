import * as THREE from 'three';
import { createLitMaterial, paintWhite } from './shaders.js';
import { mulberry32, noise2 } from './noise.js';
import {
  HOUSES,
  PATHS,
  clearanceToRects,
  distToPath,
  distToStream,
} from './layout.js';
import { planYards } from './village.js';
import { SHRINE_SITES } from './shrines.js';
import { buildLoop } from './perimeter.js';

export function createVegetation(scene, terrain, textures) {
  const rand = mulberry32(27);
  const sakuraMat = createLitMaterial({
    wind: 0.055,
    speckle: 0.9,
    nightShift: 0.72,
    detail: 0.35,
    cloud: 0.3,
    map: textures.blossom,
    mapStrength: 0.82,
    mapScale: 0.15,
  });
  const greenMat = createLitMaterial({
    wind: 0.05,
    speckle: 0.08,
    nightShift: 0.28,
    detail: 0.4,
    cloud: 0.28,
    map: textures.foliage,
    mapStrength: 0.78,
    mapScale: 0.28,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: '#6b4330',
    roughness: 0.94,
    metalness: 0,
  });

  const trees = planTrees(rand);
  addYardSakura(trees, rand);
  const fenceTrees = addFenceSakura(trees, rand);
  const nearSakura = spawnCrowns(
    [crownGeometry(4, 'sakura'), crownGeometry(11, 'sakura'), crownGeometry(19, 'sakura')],
    sakuraMat,
    trees,
    terrain,
    rand,
    'sakura',
    false,
  );
  const nearGreen = spawnCrowns(
    [greenCrownGeometry(23, true), greenCrownGeometry(31, true), greenCrownGeometry(47, true)],
    greenMat,
    trees,
    terrain,
    rand,
    'green',
    false,
  );
  const farSakura = spawnCrowns(
    [paintWhite(new THREE.SphereGeometry(1, 14, 10))],
    sakuraMat,
    trees,
    terrain,
    rand,
    'sakura',
    true,
  );
  const farGreen = spawnCrowns(
    [greenCrownGeometry(53, false), greenCrownGeometry(67, false)],
    greenMat,
    trees,
    terrain,
    rand,
    'green',
    true,
  );
  const nearWood = spawnWood(trunkMat, trees, terrain, rand, false);
  const farWood = spawnWood(trunkMat, trees, terrain, rand, true);
  scene.add(nearSakura, nearGreen, farSakura, farGreen, nearWood.trunks, nearWood.branches);
  if (farWood.trunks) scene.add(farWood.trunks);
  addGroveRocks(scene, terrain, fenceTrees, rand);
}

const SAKURA_COLORS = ['#f3b7c6', '#eea3b6', '#f7d0d8', '#e592a8', '#f8e0e6', '#e7a8b8'];
const GREEN_COLORS = ['#7aa556', '#5f8a40', '#8fb468', '#6d984c', '#4f7a38', '#9bbf72'];

const YARD_MIN = 2.3;
const YARD_MAX = 3.5;
const FENCE_MIN = 3.2;
const FENCE_MAX = 5.2;
const SAKURA_MAX = 5.8;

function yardWorld(house, lx, lz) {
  const rot = house.rot;
  return {
    x: house.x + lx * Math.cos(rot) + lz * Math.sin(rot),
    z: house.z - lx * Math.sin(rot) + lz * Math.cos(rot),
  };
}

const ROOF_EXTRA_X = 1.7;
const ROOF_EXTRA_Z = 1.55;

function roofDistance(house, x, z) {
  const rot = house.rot;
  const dx = x - house.x;
  const dz = z - house.z;
  const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
  const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
  const ox = Math.max(Math.abs(lx) - (house.w / 2 + ROOF_EXTRA_X), 0);
  const oz = Math.max(Math.abs(lz) - (house.d / 2 + ROOF_EXTRA_Z), 0);
  return Math.hypot(ox, oz);
}

function crownClearsHouses(x, z, radius) {
  for (let i = 0; i < HOUSES.length; i += 1) {
    if (roofDistance(HOUSES[i], x, z) + 0.02 < radius + 0.4) return false;
  }
  return true;
}

function yardSpotOk(house, bounds, lx, lz) {
  const doorZ = house.d / 2;
  const rear = -doorZ;
  const againstHouse = Math.abs(lx) < house.w / 2 + 0.7 && lz > rear - 0.35 && lz < doorZ + 0.4;
  if (againstHouse) return false;
  if (Math.abs(lx) > bounds.side - 0.5) return false;
  if (lz < bounds.backZ + 0.5 || lz > bounds.gateZ - 2.2) return false;
  if (lz > doorZ - 0.2 && Math.abs(lx) < bounds.gap + 1.15) return false;
  if (Math.abs(lx) < house.w * 0.28 && lz > doorZ && lz < doorZ + 1.8) return false;
  return true;
}

const CROWN_GAP = 1.05;

function crownsOverlap(trees, x, z, radius) {
  for (let i = 0; i < trees.length; i += 1) {
    const other = trees[i];
    if (Math.hypot(other.x - x, other.z - z) < (other.radius + radius) * CROWN_GAP) return true;
  }
  return false;
}

function pushSakura(trees, x, z, radius, rand) {
  const crown = Math.min(SAKURA_MAX, radius);
  trees.push({
    x,
    z,
    kind: 'sakura',
    radius: crown,
    trunk: 1.05 + crown * 0.24,
    thick: 0.42 + crown * 0.07 + rand() * 0.12,
  });
  return trees[trees.length - 1];
}

function addYardSakura(trees, rand) {
  const plan = planYards();
  const target = Math.floor(HOUSES.length * 0.3);
  const order = HOUSES.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  const planted = [];
  for (let n = 0; n < order.length && planted.length < target; n += 1) {
    const house = HOUSES[order[n]];
    const tree = placeYardTree(trees, rand, house, plan.get(house.name));
    if (tree) planted.push(tree);
  }
  return planted;
}

function placeYardTree(trees, rand, house, bounds) {
  if (!bounds) return null;
  const doorZ = house.d / 2;
  const front = bounds.gateZ - doorZ;
  if (front < 5) return null;
  const radius = YARD_MIN + rand() * (YARD_MAX - YARD_MIN);
  const flank = Math.min(bounds.side - 1.2, Math.max(bounds.gap + 1.7, 3.3));
  const clearOfRoof = ROOF_EXTRA_Z + radius + 0.4;
  const ahead = Math.max(clearOfRoof, Math.min(front * 0.62, front - 2.55));
  if (ahead > front - 2.4) return null;
  const gardenZ = doorZ + ahead;
  const spots = rand() < 0.5 ? [[-flank, gardenZ], [flank, gardenZ]] : [[flank, gardenZ], [-flank, gardenZ]];
  for (let s = 0; s < spots.length; s += 1) {
    const lx = spots[s][0];
    const lz = spots[s][1];
    if (!yardSpotOk(house, bounds, lx, lz)) continue;
    const spot = yardWorld(house, lx, lz);
    if (!crownClearsHouses(spot.x, spot.z, radius)) continue;
    if (crownsOverlap(trees, spot.x, spot.z, radius)) continue;
    return pushSakura(trees, spot.x, spot.z, radius, rand);
  }
  return null;
}

function addFenceSakura(trees, rand) {
  const loop = buildLoop(HOUSES);
  const plan = planYards();
  const hub = loop.reduce((sum, p) => ({ x: sum.x + p.x, z: sum.z + p.z }), { x: 0, z: 0 });
  hub.x /= loop.length;
  hub.z /= loop.length;
  const arcs = 5;
  const per = Math.floor(loop.length / arcs);
  const planted = [];
  const centers = [];
  for (let arc = 0; arc < arcs && centers.length < 5; arc += 1) {
    const shift = Math.floor(rand() * Math.max(1, per - 8));
    let placed = false;
    for (let step = 0; step < per && !placed; step += 5) {
      const p = loop[(arc * per + shift + step) % loop.length];
      let ox = p.x - hub.x;
      let oz = p.z - hub.z;
      const len = Math.hypot(ox, oz) || 1;
      ox /= len;
      oz /= len;
      const site = { x: p.x + ox * 18, z: p.z + oz * 18 };
      if (centers.some((c) => Math.hypot(c.x - site.x, c.z - site.z) < 68)) continue;
      const group = placeFenceCluster(trees, rand, site, loop, plan);
      if (group.length < 3) continue;
      centers.push(site);
      planted.push(...group);
      placed = true;
    }
  }
  for (let i = 0; i < loop.length && centers.length < 5; i += 4) {
    const p = loop[i];
    let ox = p.x - hub.x;
    let oz = p.z - hub.z;
    const len = Math.hypot(ox, oz) || 1;
    ox /= len;
    oz /= len;
    for (const out of [15, 22, 28]) {
      const site = { x: p.x + ox * out, z: p.z + oz * out };
      if (centers.some((c) => Math.hypot(c.x - site.x, c.z - site.z) < 68)) continue;
      const group = placeFenceCluster(trees, rand, site, loop, plan);
      if (group.length < 3) continue;
      centers.push(site);
      planted.push(...group);
      break;
    }
  }
  return planted;
}

function placeFenceCluster(trees, rand, site, loop, plan) {
  const roll = rand();
  const count = roll < 0.4 ? 3 : roll < 0.74 ? 4 : 5;
  const spots = [];
  let seed = null;
  for (let t = 0; t < 8 && !seed; t += 1) {
    const ang = rand() * Math.PI * 2;
    const reach = rand() * 2.4;
    const radius = FENCE_MIN + rand() * (FENCE_MAX - FENCE_MIN);
    const x = site.x + Math.cos(ang) * reach;
    const z = site.z + Math.sin(ang) * reach;
    if (!fenceTreeOk(trees, spots, loop, plan, x, z, radius)) continue;
    seed = { x, z, radius };
  }
  if (!seed) return [];
  spots.push(seed);
  let guard = 0;
  while (spots.length < count && guard < 48) {
    guard += 1;
    const anchor = spots[Math.floor(rand() * spots.length)];
    const radius = FENCE_MIN + rand() * (FENCE_MAX - FENCE_MIN);
    const gap = 1.05 + rand() * 1.35;
    const ang = rand() * Math.PI * 2;
    const reach = anchor.radius + radius + gap;
    const x = anchor.x + Math.cos(ang) * reach;
    const z = anchor.z + Math.sin(ang) * reach;
    if (Math.hypot(x - seed.x, z - seed.z) > 14) continue;
    if (!fenceTreeOk(trees, spots, loop, plan, x, z, radius)) continue;
    spots.push({ x, z, radius });
  }
  if (spots.length < 3) return [];
  return spots.map((spot) => pushSakura(trees, spot.x, spot.z, spot.radius, rand));
}

function fenceTreeOk(trees, spots, loop, plan, x, z, radius) {
  if (insideLoop(loop, x, z)) return false;
  if (distToPolyline(loop, x, z) < radius + 1.4) return false;
  if (insideAnyYard(plan, x, z)) return false;
  if (blockedByRoutes(x, z, radius)) return false;
  if (distToStream(x, z) < radius + 6) return false;
  if (clearanceToRects(x, z, HOUSES, 0.4) < radius + 3) return false;
  for (let i = 0; i < SHRINE_SITES.length; i += 1) {
    const site = SHRINE_SITES[i];
    if (Math.hypot(site.x - x, site.z - z) < radius + 8) return false;
  }
  for (let i = 0; i < spots.length; i += 1) {
    const other = spots[i];
    if (Math.hypot(other.x - x, other.z - z) < other.radius + radius + 0.95) return false;
  }
  if (crownsOverlap(trees, x, z, radius + 0.8)) return false;
  return true;
}

function blockedByRoutes(x, z, radius) {
  const keep = radius + 2.6;
  if (distToSegments(PATHS, x, z) < keep) return true;
  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const dx = house.faceX - house.x;
    const dz = house.faceZ - house.z;
    const len = Math.hypot(dx, dz) || 1;
    const door = {
      x: house.x + (dx / len) * (house.d / 2 + 0.4),
      z: house.z + (dz / len) * (house.d / 2 + 0.4),
    };
    if (distToSeg(x, z, door, { x: house.faceX, z: house.faceZ }) < keep) return true;
  }
  return false;
}

function insideAnyYard(plan, x, z) {
  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const bounds = plan.get(house.name);
    if (!bounds) continue;
    const dx = x - house.x;
    const dz = z - house.z;
    const c = Math.cos(house.rot);
    const s = Math.sin(house.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) < bounds.side + 1.2 && lz > bounds.backZ - 1.2 && lz < bounds.gateZ + 1.2) return true;
  }
  return false;
}

function insideLoop(loop, x, z) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
    const a = loop[i];
    const b = loop[j];
    const cross = (a.z > z) !== (b.z > z);
    if (cross && x < ((b.x - a.x) * (z - a.z)) / ((b.z - a.z) || 1e-6) + a.x) inside = !inside;
  }
  return inside;
}

function distToPolyline(loop, x, z) {
  let best = Infinity;
  for (let i = 0; i < loop.length; i += 1) {
    best = Math.min(best, distToSeg(x, z, loop[i], loop[(i + 1) % loop.length]));
  }
  return best;
}

function distToSegments(paths, x, z) {
  let best = Infinity;
  for (let p = 0; p < paths.length; p += 1) {
    const path = paths[p];
    for (let i = 0; i < path.length - 1; i += 1) best = Math.min(best, distToSeg(x, z, path[i], path[i + 1]));
  }
  return best;
}

function distToSeg(x, z, a, b) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
  return Math.hypot(a.x + abx * t - x, a.z + abz * t - z);
}

function addGroveRocks(scene, terrain, trees, rand) {
  if (!trees.length) return;
  const loop = buildLoop(HOUSES);
  const plan = planYards();
  const geo = new THREE.DodecahedronGeometry(0.38, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, trees.length * 36);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let n = 0;
  for (let i = 0; i < trees.length; i += 1) {
    const tree = trees[i];
    const want = 18 + Math.floor(rand() * 12);
    let placed = 0;
    let tries = 0;
    while (placed < want && tries < want * 4 && n < mesh.count) {
      tries += 1;
      const big = rand() < 0.2;
      const ang = rand() * Math.PI * 2;
      const reach = big ? Math.min(4.2, tree.radius * 0.78) : Math.min(2.4, tree.radius * 0.55);
      const dist = big ? 0.55 + rand() * reach : 0.08 + rand() * rand() * reach;
      const x = tree.x + Math.cos(ang) * dist;
      const z = tree.z + Math.sin(ang) * dist;
      if (insideLoop(loop, x, z) || distToPolyline(loop, x, z) < 0.8) continue;
      if (insideAnyYard(plan, x, z)) continue;
      if (blockedByRoutes(x, z, 0.45)) continue;
      const ground = terrain.sampleHeight(x, z);
      dummy.position.set(x, ground + (big ? 0.06 : 0.03), z);
      dummy.rotation.set(rand() * 1.4, rand() * Math.PI * 2, rand() * 1.2);
      const s = big ? 0.7 + rand() * 0.9 : 0.24 + rand() * rand() * 0.72;
      const flat = big ? 0.28 + rand() * 0.4 : 0.12 + rand() * 0.26;
      dummy.scale.set(s * (0.65 + rand() * 0.85), s * flat, s * (0.6 + rand() * 0.9));
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      const tone = rand();
      if (tone < 0.5) color.setRGB(0.1 + rand() * 0.07, 0.09 + rand() * 0.06, 0.08 + rand() * 0.05, THREE.SRGBColorSpace);
      else if (tone < 0.82) color.setRGB(0.2 + rand() * 0.1, 0.18 + rand() * 0.08, 0.15 + rand() * 0.07, THREE.SRGBColorSpace);
      else color.setRGB(0.32 + rand() * 0.1, 0.26 + rand() * 0.08, 0.18 + rand() * 0.06, THREE.SRGBColorSpace);
      mesh.setColorAt(n, color);
      n += 1;
      placed += 1;
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function planTrees(rand) {
  const trees = [];
  const clusters = [
    { x: -36, z: 132, n: 3, kind: 'sakura', spread: 14 },
    { x: -8, z: 188, n: 3, kind: 'sakura', spread: 16 },
    { x: -78, z: 78, n: 3, kind: 'sakura', spread: 12 },
    { x: -230, z: 120, n: 4, kind: 'sakura', spread: 18 },
    { x: -124, z: -36, n: 3, kind: 'sakura', spread: 14 },
    { x: -58, z: -8, n: 2, kind: 'sakura', spread: 8 },
    { x: -24, z: 110, n: 2, kind: 'sakura', spread: 12 },
    { x: 250, z: 96, n: 3, kind: 'sakura', spread: 16 },
    { x: 120, z: -190, n: 2, kind: 'sakura', spread: 14 },
    { x: -48, z: -190, n: 2, kind: 'green', spread: 14 },
    { x: -16, z: -150, n: 4, kind: 'green', spread: 22 },
    { x: 150, z: -130, n: 3, kind: 'green', spread: 18 },
    { x: 230, z: 16, n: 3, kind: 'green', spread: 16 },
    { x: -230, z: 70, n: 4, kind: 'sakura', spread: 22 },
    { x: -200, z: -130, n: 3, kind: 'green', spread: 18 },
    { x: 40, z: 340, n: 3, kind: 'sakura', spread: 18 },
  ];

  function blocked(x, z, radius) {
    if (Math.hypot(x, z) > 3360) return true;
    if (x > -80 && x < 240 && z > -160 && z < 210) return true;
    const waterClear = Math.hypot(x, z) > 700 ? 26 : 15;
    if (distToStream(x, z) < waterClear) return true;
    if (distToPath(x, z) < 4.8) return true;
    if (clearanceToRects(x, z, HOUSES, 0.4) < radius * 1.05 + 2.5) return true;
    for (let i = 0; i < trees.length; i += 1) {
      const other = trees[i];
      if (Math.hypot(other.x - x, other.z - z) < (other.radius + radius) * CROWN_GAP) return true;
    }
    return false;
  }

  function pushTree(x, z, kind, scale) {
    const radius = kind === 'sakura' ? Math.min(SAKURA_MAX, (scale / 1.95) * SAKURA_MAX) : 9.4 * scale;
    if (blocked(x, z, radius)) return;
    trees.push({
      x,
      z,
      kind,
      radius,
      trunk: 1.8 + radius * 0.34,
    });
  }

  for (let c = 0; c < clusters.length; c += 1) {
    const cluster = clusters[c];
    const count = cluster.n * 5;
    const spread = cluster.spread * 4.2;
    for (let i = 0; i < count; i += 1) {
      const ang = rand() * Math.PI * 2;
      const dist = (i === 0 ? 0 : rand()) * spread;
      pushTree(
        cluster.x + Math.cos(ang) * dist,
        cluster.z + Math.sin(ang) * dist,
        cluster.kind,
        1.05 + rand() * 0.75,
      );
    }
  }

  for (let i = 0; i < 240; i += 1) {
    const ang = rand() * Math.PI * 2;
    const dist = 260 + rand() * 640;
    const kind = rand() > 0.46 ? 'sakura' : 'green';
    pushTree(Math.cos(ang) * dist, Math.sin(ang) * dist, kind, 0.85 + rand() * 0.75);
  }

  const rings = [1120, 1620, 2140, 2680, 3180];
  for (let r = 0; r < rings.length; r += 1) {
    const ring = rings[r];
    const groves = Math.max(16, Math.round((Math.PI * 2 * ring) / 165));
    for (let g = 0; g < groves; g += 1) {
      const ang = (g / groves) * Math.PI * 2 + rand() * 0.12;
      const gx = Math.cos(ang) * (ring + (rand() - 0.5) * 80);
      const gz = Math.sin(ang) * (ring + (rand() - 0.5) * 80);
      const kind = rand() > 0.4 ? 'sakura' : 'green';
      const members = 8 + Math.floor(rand() * 7);
      for (let m = 0; m < members; m += 1) {
        const a2 = rand() * Math.PI * 2;
        const d2 = rand() * 54;
        const scale = 1.1 + rand() * 0.85;
        const radius = kind === 'sakura' ? Math.min(SAKURA_MAX, (scale / 1.95) * SAKURA_MAX) : 9.4 * scale;
        if (blocked(gx + Math.cos(a2) * d2, gz + Math.sin(a2) * d2, radius)) continue;
        trees.push({
          x: gx + Math.cos(a2) * d2,
          z: gz + Math.sin(a2) * d2,
          kind,
          radius,
          trunk: 1.5 + radius * 0.26,
          far: true,
        });
      }
    }
  }
  return trees;
}

function crownGeometry(seed, kind) {
  const rand = mulberry32(seed);
  const balls = [{ x: 0, y: 0.08, z: 0, r: kind === 'sakura' ? 0.58 : 0.52 }];
  const lobes = kind === 'sakura' ? 14 : 11;
  for (let i = 0; i < lobes; i += 1) {
    const ang = (i / lobes) * Math.PI * 2 + rand() * 0.4;
    const dist = 0.18 + rand() * 0.36;
    balls.push({
      x: Math.cos(ang) * dist,
      y: (rand() - 0.25) * 0.22,
      z: Math.sin(ang) * dist,
      r: 0.2 + rand() * 0.16,
    });
  }
  const geo = new THREE.SphereGeometry(1, 42, 30);
  const position = geo.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const dx = x / len;
    const dy = y / len;
    const dz = z / len;
    const lobe = noise2(dx * 2.2 + seed, dz * 2.2) * 0.62 + noise2(dx * 5.0 + dy, dz * 4.4 + seed) * 0.38;
    const radius = radiusOnRay(x, y, z, balls) * (0.95 + lobe * 0.07);
    position.setXYZ(i, dx * radius, dy * radius, dz * radius);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const rx = Math.max(maxX - minX, maxZ - minZ) * 0.5 || 1;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const height = kind === 'sakura' ? 0.76 : 0.9;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = (position.getX(i) - midX) / rx;
    const z = (position.getZ(i) - midZ) / rx;
    const y = ((position.getY(i) - minY) / rx) * height;
    position.setXYZ(i, x, y, z);
    const cluster = noise2(x * 3.2 + seed, z * 3.2);
    const petal = noise2(x * 11 + seed * 0.3, z * 11);
    const shade = (0.74 + cluster * 0.28) * (petal > 0.78 ? 1.16 : 0.94);
    const lift = 0.7 + Math.max(0, y) * 0.38;
    colors[i * 3] = shade * lift;
    colors[i * 3 + 1] = shade * lift * (petal > 0.78 ? 1.02 : 0.9);
    colors[i * 3 + 2] = shade * lift * 0.94;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const normal = geo.getAttribute('normal');
  const color = geo.getAttribute('color');
  for (let i = 0; i < color.count; i += 1) {
    const depth = 0.58 + 0.42 * Math.max(0, normal.getY(i));
    color.setXYZ(i, color.getX(i) * depth, color.getY(i) * depth, color.getZ(i) * depth);
  }
  return geo;
}

function greenCrownGeometry(seed, detail) {
  const rand = mulberry32(seed);
  const segs = detail ? 16 : 9;
  const rings = detail ? 12 : 7;
  const balls = [{
    x: (rand() - 0.5) * 0.06,
    y: 0.16,
    z: (rand() - 0.5) * 0.06,
    r: 0.36,
    shade: 0.94,
  }];
  const count = detail ? 7 : 6;
  for (let i = 0; i < count; i += 1) {
    const ang = i * 2.399963 + rand() * 0.45;
    const dist = 0.56 + rand() * 0.2;
    balls.push({
      x: Math.cos(ang) * dist,
      y: -0.04 + rand() * 0.5,
      z: Math.sin(ang) * dist,
      r: 0.28 + rand() * 0.14,
      shade: 0.72 + rand() * 0.38,
    });
  }
  balls.push({
    x: (rand() - 0.5) * 0.14,
    y: 0.5 + rand() * 0.08,
    z: (rand() - 0.5) * 0.14,
    r: 0.22 + rand() * 0.08,
    shade: 1.06,
  });

  let vcount = 0;
  let icount = 0;
  const spheres = [];
  for (let b = 0; b < balls.length; b += 1) {
    const ball = balls[b];
    const sphere = new THREE.SphereGeometry(ball.r, segs, rings);
    sphere.translate(ball.x, ball.y, ball.z);
    vcount += sphere.getAttribute('position').count;
    icount += sphere.index.count;
    spheres.push({ sphere, shade: ball.shade });
  }
  const position = new Float32Array(vcount * 3);
  const color = new Float32Array(vcount * 3);
  const index = new Uint32Array(icount);
  let ioff = 0;
  let base = 0;
  for (let s = 0; s < spheres.length; s += 1) {
    const pos = spheres[s].sphere.getAttribute('position');
    const idx = spheres[s].sphere.index.array;
    const shade = spheres[s].shade;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      position[(base + i) * 3] = pos.getX(i);
      position[(base + i) * 3 + 1] = y;
      position[(base + i) * 3 + 2] = pos.getZ(i);
      const lift = 0.8 + Math.max(0, y + 0.15) * 0.26;
      const tone = shade * lift;
      color[(base + i) * 3] = tone * 0.9;
      color[(base + i) * 3 + 1] = tone;
      color[(base + i) * 3 + 2] = tone * 0.76;
    }
    for (let i = 0; i < idx.length; i += 1) index[ioff + i] = idx[i] + base;
    base += pos.count;
    ioff += idx.length;
    spheres[s].sphere.dispose();
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < vcount; i += 1) {
    const x = position[i * 3];
    const y = position[i * 3 + 1];
    const z = position[i * 3 + 2];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const rx = Math.max(maxX - minX, maxZ - minZ) * 0.5 || 1;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  for (let i = 0; i < vcount; i += 1) {
    position[i * 3] = (position[i * 3] - midX) / rx;
    position[i * 3 + 1] = ((position[i * 3 + 1] - minY) / rx) * 0.92;
    position[i * 3 + 2] = (position[i * 3 + 2] - midZ) / rx;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  return geo;
}

function radiusOnRay(x, y, z, balls) {
  const len = Math.hypot(x, y, z) || 1;
  const dx = x / len;
  const dy = y / len;
  const dz = z / len;
  let lo = 0.04;
  let hi = 1.7;
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (blossomField(dx * mid, dy * mid, dz * mid, balls) > 1.05) lo = mid;
    else hi = mid;
  }
  return lo;
}

function blossomField(x, y, z, balls) {
  let field = 0;
  for (let i = 0; i < balls.length; i += 1) {
    const ball = balls[i];
    const dx = x - ball.x;
    const dy = (y - ball.y) / 0.92;
    const dz = z - ball.z;
    field += (ball.r * ball.r) / (dx * dx + dy * dy + dz * dz + 0.1);
  }
  return field;
}

function spawnCrowns(geometries, material, trees, terrain, rand, kind, far) {
  const palette = kind === 'sakura' ? SAKURA_COLORS : GREEN_COLORS;
  const lists = geometries.map(() => []);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < trees.length; i += 1) {
    const tree = trees[i];
    if (tree.kind !== kind || !!tree.far !== far) continue;
    const ground = terrain.sampleHeight(tree.x, tree.z);
    dummy.position.set(tree.x, ground + tree.trunk * 0.46, tree.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const stretch = 0.92 + rand() * 0.12;
    const crown = tree.kind === 'sakura' ? Math.min(SAKURA_MAX, tree.radius) : tree.radius;
    const depth = tree.kind === 'sakura' ? Math.min(SAKURA_MAX, crown * stretch) : crown * stretch;
    dummy.scale.set(crown, crown, depth);
    dummy.updateMatrix();
    color.set(palette[Math.floor(rand() * palette.length)]);
    lists[Math.floor(rand() * lists.length)].push({
      matrix: dummy.matrix.clone(),
      color: color.clone(),
    });
  }
  const group = new THREE.Group();
  for (let v = 0; v < lists.length; v += 1) {
    const list = lists[v];
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(geometries[v], material, list.length);
    for (let i = 0; i < list.length; i += 1) {
      mesh.setMatrixAt(i, list[i].matrix);
      mesh.setColorAt(i, list[i].color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = !far;
    mesh.receiveShadow = !far;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

function spawnWood(material, trees, terrain, rand, far) {
  const list = [];
  for (let i = 0; i < trees.length; i += 1) {
    if (!!trees[i].far === far) list.push(trees[i]);
  }
  if (!list.length) return { trunks: null, branches: null };
  const trunkGeo = trunkGeometry();
  const branchGeo = far ? null : branchGeometry();
  const trunks = new THREE.InstancedMesh(trunkGeo, material, list.length);
  const branches = far ? null : new THREE.InstancedMesh(branchGeo, material, list.length * 7);
  const dummy = new THREE.Object3D();
  let branchIndex = 0;
  for (let i = 0; i < list.length; i += 1) {
    const tree = list[i];
    const ground = terrain.sampleHeight(tree.x, tree.z);
    const thick = tree.thick ?? (1.35 + rand() * 0.7);
    dummy.position.set(tree.x, ground, tree.z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(thick, tree.trunk, thick);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    if (!far) {
      const arms = 6 + Math.floor(rand() * 2);
      for (let b = 0; b < arms; b += 1) {
        const ang = (b / arms) * Math.PI * 2 + rand() * 0.4;
        const reach = tree.radius * (0.28 + rand() * 0.22);
        dummy.position.set(tree.x, ground + tree.trunk * (0.48 + rand() * 0.18), tree.z);
        dummy.rotation.set(0, ang, (rand() - 0.5) * 0.18);
        dummy.scale.set(reach, reach * (0.75 + rand() * 0.35), reach);
        dummy.updateMatrix();
        branches.setMatrixAt(branchIndex, dummy.matrix);
        branchIndex += 1;
      }
    }
  }
  trunks.count = list.length;
  trunks.instanceMatrix.needsUpdate = true;
  trunks.castShadow = !far;
  trunks.receiveShadow = !far;
  trunks.frustumCulled = false;
  trunks.layers.enable(1);
  if (branches) {
    branches.count = branchIndex;
    branches.instanceMatrix.needsUpdate = true;
    branches.castShadow = true;
    branches.receiveShadow = true;
    branches.frustumCulled = false;
    branches.layers.enable(1);
  }
  return { trunks, branches };
}

function trunkGeometry() {
  const stem = tubeAlong(bowPoints(0, 0, 0.05, 0.02), 0.46, 0.2, 7);
  const left = tubeAlong(
    [
      new THREE.Vector3(0, 0.7, 0),
      new THREE.Vector3(-0.16, 0.86, 0.04),
      new THREE.Vector3(-0.42, 1.02, 0.12),
    ],
    0.16,
    0.07,
    5,
  );
  const right = tubeAlong(
    [
      new THREE.Vector3(0.02, 0.66, 0),
      new THREE.Vector3(0.22, 0.84, -0.06),
      new THREE.Vector3(0.48, 0.98, -0.16),
    ],
    0.15,
    0.06,
    5,
  );
  return mergeGeometries([stem, left, right]);
}

function branchGeometry() {
  const points = [];
  for (let i = 0; i <= 7; i += 1) {
    const t = i / 7;
    points.push(new THREE.Vector3(
      t * 0.96,
      Math.sin(t * Math.PI) * 0.34 - t * t * 0.05,
      Math.sin(t * 3.1) * 0.05,
    ));
  }
  return tubeAlong(points, 0.055, 0.012, 5);
}

function bowPoints(leanX, leanZ, bowX, bowZ) {
  const points = [];
  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6;
    points.push(new THREE.Vector3(
      leanX * t + Math.sin(t * Math.PI) * bowX,
      t,
      leanZ * t + Math.sin(t * Math.PI) * bowZ,
    ));
  }
  return points;
}

function tubeAlong(points, r0, r1, sides) {
  const positions = [];
  const indices = [];
  for (let i = 0; i < points.length; i += 1) {
    const t = i / (points.length - 1);
    const radius = r0 + (r1 - r0) * t;
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = next.clone().sub(prev).normalize();
    const helper = Math.abs(tangent.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(tangent, helper).normalize();
    const up = new THREE.Vector3().crossVectors(side, tangent).normalize();
    for (let s = 0; s < sides; s += 1) {
      const a = (s / sides) * Math.PI * 2;
      positions.push(
        p.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * radius,
        p.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * radius,
        p.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * radius,
      );
    }
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = i * sides + s;
      const b = i * sides + ((s + 1) % sides);
      const c = (i + 1) * sides + s;
      const d = (i + 1) * sides + ((s + 1) % sides);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function mergeGeometries(geos) {
  let vcount = 0;
  let icount = 0;
  for (let g = 0; g < geos.length; g += 1) {
    vcount += geos[g].getAttribute('position').count;
    icount += geos[g].index.count;
  }
  const position = new Float32Array(vcount * 3);
  const index = new Uint32Array(icount);
  let voff = 0;
  let ioff = 0;
  let base = 0;
  for (let g = 0; g < geos.length; g += 1) {
    const geo = geos[g];
    const pos = geo.getAttribute('position');
    position.set(pos.array, voff);
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 1) index[ioff + i] = idx[i] + base;
    base += pos.count;
    voff += pos.count * 3;
    ioff += idx.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  return geo;
}

