import * as THREE from 'three';
import { LAMP_LAYER } from './shaders.js';
import { BRIDGE, HOUSES, PATHS, distToStream } from './layout.js';

const lanterns = [];
let streetGlow = null;

export function createProps(scene, terrain, textures) {
  buildPavement(scene, terrain, textures);
  buildLanterns(scene, terrain, textures);
  buildRocks(scene, terrain);
  return {
    update(env, seconds) {
      for (let i = 0; i < lanterns.length; i += 1) {
        const lantern = lanterns[i];
        const glow = env.lamps * (0.8 + 0.2 * Math.sin(seconds * 0.6 + lantern.phase));
        lantern.light.intensity = glow * 16;
        lantern.pane.material.emissiveIntensity = glow * 6.5;
        lantern.sprite.material.opacity = glow;
        lantern.sprite.visible = glow > 0.04;
      }
      if (streetGlow) streetGlow.opacity = env.lamps * 0.82;
    },
  };
}

const GRAIN = 1 / 12.8;

function addRibbon(terrain, positions, uvs, colors, indices, ax, az, bx, bz, half, seed) {
  const shade = new THREE.Color();
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  if (length < 0.4) return;
  const steps = Math.max(1, Math.round(length / 1.05));
  const inv = 1 / length;
  const sx = -dz * inv;
  const sz = dx * inv;
  let prev = -1;
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const x = ax + dx * t;
    const z = az + dz * t;
    const nearBridge = Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 18;
    if (distToStream(x, z) < 6.5 && !nearBridge) {
      prev = -1;
      continue;
    }
    const y = terrain.sampleHeight(x, z) + 0.045;
    const base = positions.length / 3;
    const wobble = Math.sin(s * 2.1 + seed) * 0.03;
    const lx = x + sx * (-half + wobble);
    const lz = z + sz * (-half + wobble);
    const rx = x + sx * (half - wobble);
    const rz = z + sz * (half - wobble);
    positions.push(lx, y, lz);
    positions.push(rx, y, rz);
    uvs.push(lx * GRAIN, lz * GRAIN, rx * GRAIN, rz * GRAIN);
    const earthen = half < 1.2;
    pathShade(shade, s, seed, 0, earthen);
    colors.push(shade.r, shade.g, shade.b);
    pathShade(shade, s, seed, 1, earthen);
    colors.push(shade.r, shade.g, shade.b);
    if (prev >= 0) indices.push(prev, prev + 1, base, prev + 1, base + 1, base);
    prev = base;
  }
}

function hash01(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function pathShade(shade, step, seed, side) {
  const h = hash01(step * 2.7 + seed * 8.1 + side * 5.3);
  const h2 = hash01(step * 0.41 + seed * 2.2 + side * 1.7);
  const patch = 0.74 + h * 0.12;
  const cool = (h2 - 0.5) * 0.02;
  shade.setRGB(patch + cool * 0.15, patch, patch + cool);
}

function roadSegments() {
  const segs = [];
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      segs.push({
        ax: path[i].x,
        az: path[i].z,
        bx: path[i + 1].x,
        bz: path[i + 1].z,
      });
    }
  }
  let guard = 0;
  while (guard < 24) {
    guard += 1;
    let split = false;
    for (let i = 0; i < segs.length && !split; i += 1) {
      for (let end = 0; end < 2 && !split; end += 1) {
        const px = end === 0 ? segs[i].ax : segs[i].bx;
        const pz = end === 0 ? segs[i].az : segs[i].bz;
        for (let j = 0; j < segs.length; j += 1) {
          if (i === j) continue;
          const seg = segs[j];
          const abx = seg.bx - seg.ax;
          const abz = seg.bz - seg.az;
          const len2 = abx * abx + abz * abz || 1;
          const t = ((px - seg.ax) * abx + (pz - seg.az) * abz) / len2;
          if (t <= 0.04 || t >= 0.96) continue;
          const qx = seg.ax + abx * t;
          const qz = seg.az + abz * t;
          if (Math.hypot(qx - px, qz - pz) > 0.45) continue;
          segs.splice(j, 1,
            { ax: seg.ax, az: seg.az, bx: qx, bz: qz },
            { ax: qx, az: qz, bx: seg.bx, bz: seg.bz });
          split = true;
          break;
        }
      }
    }
    if (!split) {
      for (let i = 0; i < segs.length && !split; i += 1) {
        for (let j = i + 1; j < segs.length && !split; j += 1) {
          const hit = segmentCross(segs[i], segs[j]);
          if (!hit) continue;
          const a = segs[i];
          const b = segs[j];
          segs.splice(j, 1,
            { ax: b.ax, az: b.az, bx: hit.x, bz: hit.z },
            { ax: hit.x, az: hit.z, bx: b.bx, bz: b.bz });
          segs.splice(i, 1,
            { ax: a.ax, az: a.az, bx: hit.x, bz: hit.z },
            { ax: hit.x, az: hit.z, bx: a.bx, bz: a.bz });
          split = true;
        }
      }
    }
    if (!split) break;
  }
  return segs;
}

function segmentCross(a, b) {
  const rx = a.bx - a.ax;
  const rz = a.bz - a.az;
  const sx = b.bx - b.ax;
  const sz = b.bz - b.az;
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b.ax - a.ax) * sz - (b.az - a.az) * sx) / denom;
  const u = ((b.ax - a.ax) * rz - (b.az - a.az) * rx) / denom;
  if (t <= 0.04 || t >= 0.96 || u <= 0.04 || u >= 0.96) return null;
  return { x: a.ax + rx * t, z: a.az + rz * t };
}

function roadRun(x, z, ux, uz, segs) {
  let total = 0;
  let cx = x;
  let cz = z;
  let dx = ux;
  let dz = uz;
  const used = new Set();
  for (let step = 0; step < 8; step += 1) {
    let best = -1;
    let bestLen = 0;
    let bend = null;
    for (let i = 0; i < segs.length; i += 1) {
      if (used.has(i)) continue;
      const seg = segs[i];
      for (let end = 0; end < 2; end += 1) {
        const sx = end === 0 ? seg.ax : seg.bx;
        const sz = end === 0 ? seg.az : seg.bz;
        const ex = end === 0 ? seg.bx : seg.ax;
        const ez = end === 0 ? seg.bz : seg.az;
        if (Math.hypot(sx - cx, sz - cz) > 0.6) continue;
        const run = Math.hypot(ex - sx, ez - sz);
        if (run < 0.4) continue;
        const hx = (ex - sx) / run;
        const hz = (ez - sz) / run;
        if (hx * dx + hz * dz < 0.94) continue;
        if (run > bestLen) {
          best = i;
          bestLen = run;
          bend = { hx, hz, ex, ez, run };
        }
      }
    }
    if (best < 0) break;
    used.add(best);
    total += bend.run;
    cx = bend.ex;
    cz = bend.ez;
    dx = bend.hx;
    dz = bend.hz;
  }
  return total;
}

function angDelta(from, to) {
  let delta = to - from;
  while (delta < 0) delta += Math.PI * 2;
  while (delta >= Math.PI * 2) delta -= Math.PI * 2;
  return delta;
}

function cornerHitsHouse(x, z) {
  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const dx = x - house.x;
    const dz = z - house.z;
    const lx = dx * Math.cos(house.rot) - dz * Math.sin(house.rot);
    const lz = dx * Math.sin(house.rot) + dz * Math.cos(house.rot);
    if (Math.abs(lx) < house.w / 2 + 1.4 && lz > -(house.d / 2 + 1.4) && lz < house.d / 2 + 1.4) {
      return true;
    }
  }
  return false;
}

function bendKey(x, z) {
  return `${Math.round(x * 10)},${Math.round(z * 10)}`;
}

function planBends() {
  const fillets = [];
  const trim = new Map();
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 1; i < path.length - 1; i += 1) {
      const prev = path[i - 1];
      const node = path[i];
      const next = path[i + 1];
      let others = 0;
      for (let q = 0; q < PATHS.length; q += 1) {
        const other = PATHS[q];
        for (let j = 0; j < other.length; j += 1) {
          if (q === p && Math.abs(j - i) <= 1) continue;
          if (Math.hypot(other[j].x - node.x, other[j].z - node.z) < 0.6) others += 1;
        }
      }
      if (others > 0) continue;
      const ax = node.x - prev.x;
      const az = node.z - prev.z;
      const bx = next.x - node.x;
      const bz = next.z - node.z;
      const la = Math.hypot(ax, az);
      const lb = Math.hypot(bx, bz);
      if (la < 1 || lb < 1) continue;
      const uax = ax / la;
      const uaz = az / la;
      const ubx = bx / lb;
      const ubz = bz / lb;
      const dot = Math.max(-1, Math.min(1, uax * ubx + uaz * ubz));
      const phi = Math.acos(dot);
      if (phi < 0.09) continue;
      const half = 2.15;
      const maxSetback = Math.min(la, lb) * 0.46;
      let radius = 7.2;
      let setback = radius * Math.tan(phi / 2);
      if (setback > maxSetback) {
        setback = maxSetback;
        radius = setback / Math.tan(phi / 2);
      }
      if (radius < half + 0.45) {
        fillets.push({
          x: node.x,
          z: node.z,
          pie: true,
          ux: uax,
          uz: uaz,
          vx: ubx,
          vz: ubz,
        });
        continue;
      }
      const cross = uax * ubz - uaz * ubx;
      const right = cross < 0;
      const nx = right ? uaz : -uaz;
      const nz = right ? -uax : uax;
      const t1x = node.x - uax * setback;
      const t1z = node.z - uaz * setback;
      const t2x = node.x + ubx * setback;
      const t2z = node.z + ubz * setback;
      const fillet = {
        x: node.x,
        z: node.z,
        cx: t1x + nx * radius,
        cz: t1z + nz * radius,
        radius,
        setback,
        t1x,
        t1z,
        t2x,
        t2z,
      };
      fillets.push(fillet);
      trim.set(bendKey(node.x, node.z), setback);
    }
  }
  return { fillets, trim };
}

function addBendPie(terrain, positions, uvs, colors, indices, bend, shade, half) {
  const cross = bend.ux * bend.vz - bend.uz * bend.vx;
  const left = cross < 0;
  function edge(ux, uz) {
    const nx = left ? -uz : uz;
    const nz = left ? ux : -ux;
    return {
      x: bend.x + nx * half,
      z: bend.z + nz * half,
    };
  }
  const start = edge(bend.ux, bend.uz);
  const end = edge(bend.vx, bend.vz);
  let a0 = Math.atan2(start.x - bend.x, start.z - bend.z);
  const a1 = Math.atan2(end.x - bend.x, end.z - bend.z);
  let sweep = a1 - a0;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  while (sweep < -Math.PI) sweep += Math.PI * 2;
  if (Math.abs(sweep) < 0.08) return;
  const steps = Math.max(3, Math.round(Math.abs(sweep) / 0.14));
  const seed = bend.x * 0.17 + bend.z * 0.13;
  const hub = positions.length / 3;
  const hy = terrain.sampleHeight(bend.x, bend.z) + 0.05;
  positions.push(bend.x, hy, bend.z);
  uvs.push(bend.x * GRAIN, bend.z * GRAIN);
  pathShade(shade, 0, seed, 0);
  colors.push(shade.r, shade.g, shade.b);
  const radius = half + 0.2;
  let prev = -1;
  for (let s = 0; s <= steps; s += 1) {
    const ang = a0 + sweep * (s / steps);
    const x = bend.x + Math.sin(ang) * radius;
    const z = bend.z + Math.cos(ang) * radius;
    const y = terrain.sampleHeight(x, z) + 0.05;
    const index = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(x * GRAIN, z * GRAIN);
    pathShade(shade, s + 1, seed, s % 2);
    colors.push(shade.r, shade.g, shade.b);
    if (prev >= 0) indices.push(hub, prev, index);
    prev = index;
  }
}

function addBendArcs(terrain, positions, uvs, colors, indices, fillets) {
  const half = 2.15;
  const shade = new THREE.Color();
  for (let f = 0; f < fillets.length; f += 1) {
    const bend = fillets[f];
    if (bend.pie) {
      addBendPie(terrain, positions, uvs, colors, indices, bend, shade, half);
      continue;
    }
    let a0 = Math.atan2(bend.t1x - bend.cx, bend.t1z - bend.cz);
    const a1 = Math.atan2(bend.t2x - bend.cx, bend.t2z - bend.cz);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    if (Math.abs(sweep) < 0.12) continue;
    const steps = Math.max(6, Math.round(Math.abs(sweep) / 0.11));
    const seed = bend.x * 0.17 + bend.z * 0.13;
    let prev = -1;
    for (let s = 0; s <= steps; s += 1) {
      const ang = a0 + sweep * (s / steps);
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      const ox = bend.cx + sx * (bend.radius + half);
      const oz = bend.cz + sz * (bend.radius + half);
      const ix = bend.cx + sx * (bend.radius - half);
      const iz = bend.cz + sz * (bend.radius - half);
      const y = terrain.sampleHeight((ox + ix) * 0.5, (oz + iz) * 0.5) + 0.05;
      const base = positions.length / 3;
      positions.push(ix, y, iz, ox, y, oz);
      uvs.push(ix * GRAIN, iz * GRAIN, ox * GRAIN, oz * GRAIN);
      pathShade(shade, s, seed, 0);
      colors.push(shade.r, shade.g, shade.b);
      pathShade(shade, s, seed, 1);
      colors.push(shade.r, shade.g, shade.b);
      if (prev >= 0) indices.push(prev, prev + 1, base, prev + 1, base + 1, base);
      prev = base;
    }
  }
}

function addRoadCorners(terrain, positions, uvs, colors, indices) {
  const half = 2.15;
  const segs = roadSegments();
  const nodes = [];
  function nodeAt(x, z) {
    for (let i = 0; i < nodes.length; i += 1) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) < 0.6) return nodes[i];
    }
    const node = { x, z, arms: [] };
    nodes.push(node);
    return node;
  }
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) continue;
    const ux = dx / len;
    const uz = dz / len;
    nodeAt(seg.ax, seg.az).arms.push({
      x: ux,
      z: uz,
      len: roadRun(seg.ax, seg.az, ux, uz, segs),
      ang: Math.atan2(ux, uz),
    });
    nodeAt(seg.bx, seg.bz).arms.push({
      x: -ux,
      z: -uz,
      len: roadRun(seg.bx, seg.bz, -ux, -uz, segs),
      ang: Math.atan2(-ux, -uz),
    });
  }

  const shade = new THREE.Color();
  for (let n = 0; n < nodes.length; n += 1) {
    const node = nodes[n];
    const arms = [];
    for (let i = 0; i < node.arms.length; i += 1) {
      const arm = node.arms[i];
      const twin = arms.find((other) => angDelta(other.ang, arm.ang) < 0.22 || angDelta(arm.ang, other.ang) < 0.22);
      if (twin) {
        if (arm.len > twin.len) {
          twin.x = arm.x;
          twin.z = arm.z;
          twin.len = arm.len;
          twin.ang = arm.ang;
        }
      } else {
        arms.push({ ...arm });
      }
    }
    if (arms.length < 3) continue;
    arms.sort((a, b) => a.ang - b.ang);
    for (let i = 0; i < arms.length; i += 1) {
      const d1 = arms[i];
      const d2 = arms[(i + 1) % arms.length];
      const delta = angDelta(d1.ang, d2.ang);
      if (delta < 0.4 || delta > 2.9) continue;
      let bx = d1.x + d2.x;
      let bz = d1.z + d2.z;
      const bl = Math.hypot(bx, bz);
      if (bl < 0.08) continue;
      bx /= bl;
      bz /= bl;
      let radius = half / Math.sin(delta / 2) + 0.8;
      if (delta < 1.55) radius = Math.max(radius, 16);
      radius = Math.min(radius, 18);
      while (radius > half + 0.5) {
        const noseX = node.x + bx * (radius - 0.3);
        const noseZ = node.z + bz * (radius - 0.3);
        if (!cornerHitsHouse(noseX, noseZ) && distToStream(noseX, noseZ) >= 7.5) break;
        radius -= 0.7;
      }
      const start = Math.atan2(bx, bz) - delta / 2;
      const steps = Math.max(5, Math.round(delta / 0.1));
      const seed = node.x * 0.17 + node.z * 0.13 + i;
      const hub = positions.length / 3;
      const hy = terrain.sampleHeight(node.x, node.z) + 0.05;
      positions.push(node.x, hy, node.z);
      uvs.push(node.x * GRAIN, node.z * GRAIN);
      pathShade(shade, 0, seed, 0);
      colors.push(shade.r, shade.g, shade.b);
      let prev = -1;
      for (let s = 0; s <= steps; s += 1) {
        const ang = start + delta * (s / steps);
        const x = node.x + Math.sin(ang) * radius;
        const z = node.z + Math.cos(ang) * radius;
        const y = terrain.sampleHeight(x, z) + 0.05;
        const index = positions.length / 3;
        positions.push(x, y, z);
        uvs.push(x * GRAIN, z * GRAIN);
        pathShade(shade, s + 1, seed, s % 2);
        colors.push(shade.r, shade.g, shade.b);
        if (prev >= 0) indices.push(hub, prev, index);
        prev = index;
      }
    }
  }
}

function gatePoint(house) {
  const dx = house.faceX - house.x;
  const dz = house.faceZ - house.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: house.faceX - (dx / len) * 2.7,
    z: house.faceZ - (dz / len) * 2.7,
  };
}

function buildPavement(scene, terrain, textures) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const bends = planBends();
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      const a = path[i];
      const b = path[i + 1];
      let ax = a.x;
      let az = a.z;
      let bx = b.x;
      let bz = b.z;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const trimA = bends.trim.get(bendKey(ax, az)) || 0;
      const trimB = bends.trim.get(bendKey(bx, bz)) || 0;
      if (trimA + trimB < len - 0.4) {
        ax += (dx / len) * trimA;
        az += (dz / len) * trimA;
        bx -= (dx / len) * trimB;
        bz -= (dz / len) * trimB;
      }
      addRibbon(terrain, positions, uvs, colors, indices, ax, az, bx, bz, 2.15, p * 1.7);
    }
  }
  addBendArcs(terrain, positions, uvs, colors, indices, bends.fillets);
  addRoadCorners(terrain, positions, uvs, colors, indices);

  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const dx = house.faceX - house.x;
    const dz = house.faceZ - house.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const door = house.d / 2 + 0.4;
    const street = len;
    addRibbon(
      terrain,
      positions,
      uvs,
      colors,
      indices,
      house.x + ux * door,
      house.z + uz * door,
      house.x + ux * street,
      house.z + uz * street,
      0.72,
      i * 0.6,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = textures.stone.clone();
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map,
    color: '#9a958e',
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
}

function nearGate(x, z) {
  for (let i = 0; i < HOUSES.length; i += 1) {
    const gate = gatePoint(HOUSES[i]);
    if (Math.hypot(gate.x - x, gate.z - z) < 2.5) return true;
  }
  return false;
}

function buildLanterns(scene, terrain, textures) {
  const wood = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: '#5c3d28',
    roughness: 0.84,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: '#3a424a',
    roughness: 0.72,
  });
  const paneMat = new THREE.MeshStandardMaterial({
    color: '#fff1d4',
    emissive: '#ffc56a',
    emissiveIntensity: 0,
    roughness: 0.4,
    toneMapped: false,
  });
  streetGlow = new THREE.MeshBasicMaterial({
    map: textures.glow,
    color: '#ff9a3c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  let index = 0;
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      const a = path[i];
      const b = path[i + 1];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.round(length / 16));
      for (let s = 1; s <= steps; s += 1) {
        const t = s / (steps + 0.2);
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        if (distToStream(x, z) < 8) continue;
        const side = index % 2 === 0 ? 1 : -1;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = x + (-dz / len) * side * 3.35;
        const pz = z + (dx / len) * side * 3.35;
        if (nearGate(px, pz)) continue;
        placeLantern(scene, terrain, wood, roof, paneMat, textures, px, pz, index);
        index += 1;
      }
    }
  }
}

function placeLantern(scene, terrain, wood, roof, paneMat, textures, x, z, index) {
  const y = terrain.sampleHeight(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const footing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), wood);
  footing.position.y = 0.04;
  footing.castShadow = true;
  footing.receiveShadow = true;
  group.add(footing);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.72, 0.1), wood);
  post.position.y = 0.94;
  post.castShadow = true;
  group.add(post);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.46), wood);
  frame.position.y = 1.78;
  frame.castShadow = true;
  group.add(frame);

  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.34), paneMat.clone());
  pane.position.y = 1.78;
  group.add(pane);

  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), streetGlow);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.12;
  pool.renderOrder = 3;
  group.add(pool);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.22, 4), roof);
  cap.position.y = 2.12;
  cap.rotation.y = Math.PI / 4;
  cap.castShadow = true;
  group.add(cap);

  const finial = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.06), wood);
  finial.position.y = 2.26;
  group.add(finial);

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textures.glow,
    color: '#ffb03a',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0,
  }));
  sprite.position.y = 2.55;
  sprite.scale.set(7.2, 7.2, 1);
  group.add(sprite);

  const light = new THREE.PointLight('#ffaa66', 0, 16, 2);
  light.position.y = 1.9;
  light.layers.set(LAMP_LAYER);
  if (index % 3 === 0) group.add(light);

  lanterns.push({ light, pane, sprite, phase: index * 0.7 });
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

