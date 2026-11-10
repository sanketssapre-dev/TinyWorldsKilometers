import * as THREE from 'three';
import { createLitMaterial, paintWhite } from './shaders.js';
import { mulberry32, noise2 } from './noise.js';
import {
  FIELDS,
  HOUSES,
  STREAM,
  clearanceToRects,
  distToPath,
  distToStream,
  streamFrame,
} from './layout.js';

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
    mapScale: 0.34,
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
  const grassMat = createLitMaterial({
    wind: 0.2,
    speckle: 0,
    nightShift: 0.12,
    detail: 0.4,
    cloud: 0.4,
    side: THREE.DoubleSide,
    polygonOffset: true,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: '#a07858',
    roughness: 0.94,
    metalness: 0,
  });

  const trees = planTrees(rand);
  const sakuraMesh = spawnCrowns(
    [crownGeometry(4, 'sakura'), crownGeometry(11, 'sakura'), crownGeometry(19, 'sakura')],
    sakuraMat,
    trees,
    terrain,
    rand,
    'sakura',
  );
  const greenMesh = spawnCrowns(
    [crownGeometry(23, 'green'), crownGeometry(31, 'green')],
    greenMat,
    trees,
    terrain,
    rand,
    'green',
  );
  const wood = spawnWood(trunkMat, trees, terrain, rand);
  scene.add(sakuraMesh, greenMesh, wood.trunks, wood.branches);

  const bamboo = spawnBamboo(scene, terrain, textures, rand);
  const grass = spawnGrass(scene, grassMat, terrain, rand);
  const reeds = spawnReeds(scene, grassMat, terrain, rand);
  scene.add(grass, reeds);

  const habitats = [];
  for (let i = 0; i < trees.length; i += 3) {
    const tree = trees[i];
    const y = terrain.sampleHeight(tree.x, tree.z);
    habitats.push({ x: tree.x, y: y + 1.4 + rand() * 3.2, z: tree.z });
  }
  for (let i = 0; i < STREAM.length; i += 18) {
    const f = streamFrame(i);
    habitats.push({
      x: f.x + f.sx * 12,
      y: terrain.sampleHeight(f.x, f.z) + 1.1 + rand() * 1.6,
      z: f.z + f.sz * 12,
    });
  }

  return { habitats, bamboo };
}

const SAKURA_COLORS = ['#f3b7c6', '#eea3b6', '#f7d0d8', '#e592a8', '#f8e0e6', '#e7a8b8'];
const GREEN_COLORS = ['#7aa556', '#5f8a40', '#8fb468', '#6d984c', '#4f7a38', '#9bbf72'];

function planTrees(rand) {
  const trees = [];
  const clusters = [
    { x: -36, z: 132, n: 3, kind: 'sakura', spread: 14 },
    { x: -8, z: 188, n: 3, kind: 'sakura', spread: 16 },
    { x: -78, z: 78, n: 3, kind: 'sakura', spread: 12 },
    { x: -156, z: 28, n: 5, kind: 'sakura', spread: 20 },
    { x: -124, z: -36, n: 3, kind: 'sakura', spread: 14 },
    { x: -58, z: -8, n: 2, kind: 'sakura', spread: 8 },
    { x: 24, z: 18, n: 2, kind: 'sakura', spread: 10 },
    { x: 128, z: 22, n: 3, kind: 'sakura', spread: 12 },
    { x: 52, z: -46, n: 2, kind: 'sakura', spread: 10 },
    { x: 96, z: -78, n: 2, kind: 'green', spread: 12 },
    { x: -16, z: -150, n: 4, kind: 'green', spread: 22 },
    { x: 150, z: -130, n: 3, kind: 'green', spread: 18 },
    { x: 230, z: 16, n: 3, kind: 'green', spread: 16 },
    { x: -230, z: 70, n: 4, kind: 'sakura', spread: 22 },
    { x: -200, z: -130, n: 3, kind: 'green', spread: 18 },
    { x: 40, z: 210, n: 3, kind: 'sakura', spread: 16 },
  ];

  function blocked(x, z, radius) {
    if (Math.hypot(x, z) > 780) return true;
    if (x > 8 && x < 42 && z > 48 && z < 108) return true;
    if (distToStream(x, z) < 15) return true;
    if (distToPath(x, z) < 3.6) return true;
    if (clearanceToRects(x, z, HOUSES, 1.4) < radius * 0.22) return true;
    if (clearanceToRects(x, z, FIELDS, 0.4) < 1.2) return true;
    for (let i = 0; i < trees.length; i += 1) {
      const other = trees[i];
      if (Math.hypot(other.x - x, other.z - z) < (other.radius + radius) * 0.42) return true;
    }
    return false;
  }

  function pushTree(x, z, kind, scale) {
    const radius = (kind === 'sakura' ? 8.6 : 9.4) * scale;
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
    for (let i = 0; i < cluster.n; i += 1) {
      const ang = rand() * Math.PI * 2;
      const dist = (i === 0 ? 0 : rand()) * cluster.spread;
      pushTree(
        cluster.x + Math.cos(ang) * dist,
        cluster.z + Math.sin(ang) * dist,
        cluster.kind,
        1.05 + rand() * 0.75,
      );
    }
  }

  for (let i = 0; i < 48; i += 1) {
    const ang = rand() * Math.PI * 2;
    const dist = 190 + rand() * 280;
    const kind = rand() > 0.5 ? 'sakura' : 'green';
    pushTree(Math.cos(ang) * dist, Math.sin(ang) * dist, kind, 0.85 + rand() * 0.7);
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
    const radius = radiusOnRay(x, y, z, balls) * (0.9 + lobe * 0.18);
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
  const height = kind === 'sakura' ? 0.84 : 0.96;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = (position.getX(i) - midX) / rx;
    const z = (position.getZ(i) - midZ) / rx;
    const y = ((position.getY(i) - minY) / rx) * height;
    position.setXYZ(i, x, y, z);
    const shade = 0.9 + noise2(x * 3.5 + seed, z * 3.5) * 0.18;
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.98;
    colors[i * 3 + 2] = shade * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
    field += (ball.r * ball.r) / (dx * dx + dy * dy + dz * dz + 0.045);
  }
  return field;
}

function spawnCrowns(geometries, material, trees, terrain, rand, kind) {
  const palette = kind === 'sakura' ? SAKURA_COLORS : GREEN_COLORS;
  const lists = geometries.map(() => []);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < trees.length; i += 1) {
    const tree = trees[i];
    if (tree.kind !== kind) continue;
    const ground = terrain.sampleHeight(tree.x, tree.z);
    dummy.position.set(tree.x, ground + tree.trunk * 0.46, tree.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(tree.radius, tree.radius, tree.radius * (0.92 + rand() * 0.12));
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
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

function spawnWood(material, trees, terrain, rand) {
  const trunkGeo = trunkGeometry();
  const branchGeo = branchGeometry();
  const trunks = new THREE.InstancedMesh(trunkGeo, material, Math.max(1, trees.length));
  const branches = new THREE.InstancedMesh(branchGeo, material, Math.max(1, trees.length * 7));
  const dummy = new THREE.Object3D();
  let branchIndex = 0;
  for (let i = 0; i < trees.length; i += 1) {
    const tree = trees[i];
    const ground = terrain.sampleHeight(tree.x, tree.z);
    const thick = 1.35 + rand() * 0.7;
    dummy.position.set(tree.x, ground, tree.z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(thick, tree.trunk, thick);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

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
  trunks.count = trees.length;
  branches.count = branchIndex;
  trunks.instanceMatrix.needsUpdate = true;
  branches.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  branches.castShadow = true;
  branches.receiveShadow = true;
  trunks.frustumCulled = false;
  branches.frustumCulled = false;
  trunks.layers.enable(1);
  branches.layers.enable(1);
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

function spawnBamboo(scene, terrain, textures, rand) {
  const stalkGeo = new THREE.CylinderGeometry(0.07, 0.11, 1, 6);
  const leafGeo = leafSpray();
  const stalkMat = new THREE.MeshStandardMaterial({ color: '#7a8f48', roughness: 0.78 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leaf,
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const spots = [
    [86, -34],
    [62, -38],
    [108, -16],
    [-24, -70],
    [12, 22],
  ];
  const stalks = [];
  const leaves = [];
  for (let s = 0; s < spots.length; s += 1) {
    const [cx, cz] = spots[s];
    const n = 7 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i += 1) {
      const x = cx + (rand() - 0.5) * 7;
      const z = cz + (rand() - 0.5) * 7;
      if (distToPath(x, z) < 3 || clearanceToRects(x, z, HOUSES, 0) < 0.4) continue;
      const h = 7 + rand() * 5;
      stalks.push({ x, z, h, ground: terrain.sampleHeight(x, z) });
      const ground = terrain.sampleHeight(x, z);
      leaves.push({ x, z, y: ground + h * 0.92, s: 1.5 + rand() * 0.7, tilt: 0.2 + rand() * 0.4 });
      leaves.push({ x, z, y: ground + h * 0.62, s: 0.8 + rand() * 0.45, tilt: 0.6 + rand() * 0.4 });
    }
  }
  const stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, Math.max(1, stalks.length));
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leaves.length));
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stalks.length; i += 1) {
    const stalk = stalks[i];
    dummy.position.set(stalk.x, stalk.ground + stalk.h * 0.5, stalk.z);
    dummy.rotation.set(0, rand() * 3, (rand() - 0.5) * 0.08);
    dummy.scale.set(1, stalk.h, 1);
    dummy.updateMatrix();
    stalkMesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < leaves.length; i += 1) {
    const leaf = leaves[i];
    dummy.position.set(leaf.x, leaf.y, leaf.z);
    dummy.rotation.set(leaf.tilt, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    dummy.scale.set(leaf.s, leaf.s, leaf.s);
    dummy.updateMatrix();
    leafMesh.setMatrixAt(i, dummy.matrix);
  }
  stalkMesh.count = stalks.length;
  leafMesh.count = leaves.length;
  stalkMesh.instanceMatrix.needsUpdate = true;
  leafMesh.instanceMatrix.needsUpdate = true;
  stalkMesh.castShadow = true;
  leafMesh.castShadow = true;
  scene.add(stalkMesh, leafMesh);
  return leafMesh;
}

function leafSpray() {
  const parts = [];
  for (let i = 0; i < 3; i += 1) {
    const plane = new THREE.PlaneGeometry(1.8, 1.15);
    plane.rotateY(i * 1.05);
    plane.rotateX(-0.85);
    plane.translate(0, 0.2, 0);
    parts.push(plane);
  }
  return mergeWithUv(parts);
}

function mergeWithUv(geos) {
  let vcount = 0;
  let icount = 0;
  for (let g = 0; g < geos.length; g += 1) {
    vcount += geos[g].getAttribute('position').count;
    icount += geos[g].index.count;
  }
  const position = new Float32Array(vcount * 3);
  const uv = new Float32Array(vcount * 2);
  const index = new Uint32Array(icount);
  let voff = 0;
  let uoff = 0;
  let ioff = 0;
  let base = 0;
  for (let g = 0; g < geos.length; g += 1) {
    const geo = geos[g];
    const pos = geo.getAttribute('position');
    const tex = geo.getAttribute('uv');
    position.set(pos.array, voff);
    uv.set(tex.array, uoff);
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 1) index[ioff + i] = idx[i] + base;
    base += pos.count;
    voff += pos.count * 3;
    uoff += pos.count * 2;
    ioff += idx.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  return geo;
}

function spawnGrass(scene, material, terrain, rand) {
  const geometry = paintWhite(grassGeometry());
  const mesh = new THREE.InstancedMesh(geometry, material, 1600);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = ['#7eae55', '#6a9848', '#8fb862', '#5e8a3e', '#97b56a'];
  let n = 0;
  let guard = 0;
  while (n < 1600 && guard < 8000) {
    guard += 1;
    const x = (rand() - 0.5) * 900;
    const z = (rand() - 0.5) * 900;
    if (distToStream(x, z) < 8) continue;
    if (distToPath(x, z) < 2.2) continue;
    if (clearanceToRects(x, z, HOUSES, 0.5) < 0.2) continue;
    if (clearanceToRects(x, z, FIELDS, 0) < 0) continue;
    const y = terrain.sampleHeight(x, z);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    const s = 0.7 + rand() * 1.1;
    dummy.scale.set(s, 0.55 + rand() * 0.7, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
    color.set(palette[n % palette.length]);
    mesh.setColorAt(n, color);
    n += 1;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

function spawnReeds(scene, material, terrain, rand) {
  const geometry = paintWhite(grassGeometry());
  const mesh = new THREE.InstancedMesh(geometry, material, 420);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let n = 0;
  for (let i = 12; i < STREAM.length - 12 && n < 420; i += 2) {
    if (rand() > 0.55) continue;
    const f = streamFrame(i);
    const side = rand() > 0.5 ? 1 : -1;
    const dist = 8 + rand() * 5;
    const x = f.x + f.sx * side * dist;
    const z = f.z + f.sz * side * dist;
    dummy.position.set(x, terrain.sampleHeight(x, z), z);
    dummy.rotation.set(0, rand() * 6, 0);
    const s = 0.5 + rand() * 0.5;
    dummy.scale.set(s, 1.3 + rand() * 0.8, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
    color.set(rand() > 0.5 ? '#7f9a48' : '#a08a52');
    mesh.setColorAt(n, color);
    n += 1;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function grassGeometry() {
  const positions = [];
  function plane(rot) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const pts = [
      [-0.45, 0, 0],
      [0.45, 0, 0],
      [0.22, 0.9, 0],
      [-0.45, 0, 0],
      [0.22, 0.9, 0],
      [-0.28, 0.82, 0.04],
    ];
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      positions.push(p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c);
    }
  }
  plane(0);
  plane(Math.PI / 2);
  plane(Math.PI / 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
