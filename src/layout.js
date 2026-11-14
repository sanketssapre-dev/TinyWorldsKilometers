import * as THREE from 'three';
import { clamp, noise2, smoothstep } from './noise.js';

export const WATER_Y = 0.55;

const streamCore = [
  new THREE.Vector3(-18, 0, -520),
  new THREE.Vector3(-34, 0, -390),
  new THREE.Vector3(-58, 0, -250),
  new THREE.Vector3(-96, 0, -130),
  new THREE.Vector3(-132, 0, -20),
  new THREE.Vector3(-138, 0, 70),
  new THREE.Vector3(-104, 0, 160),
  new THREE.Vector3(-58, 0, 250),
  new THREE.Vector3(-16, 0, 360),
  new THREE.Vector3(18, 0, 480),
];

function extendStream(points, sign) {
  const head = sign < 0;
  const a = head ? points[0] : points[points.length - 1];
  const b = head ? points[1] : points[points.length - 2];
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const extra = [];
  for (let i = 1; i <= 9; i += 1) {
    const along = i * 820;
    const meander = Math.sin(i * 0.68 + (head ? 0.4 : 1.7)) * (8 + i * 16);
    extra.push(new THREE.Vector3(
      a.x + ux * along + (-uz) * meander,
      0,
      a.z + uz * along + ux * meander,
    ));
  }
  return head ? extra.reverse().concat(points) : points.concat(extra);
}

function noise1(t) {
  return noise2(t, 1.6) * 0.7 + noise2(t * 2.13 + 4.7, 8.8) * 0.3;
}

function courseBlocked(x, z) {
  if (x > -40 && x < 250 && z > -90 && z < 100) return true;
  if (x > -210 && x < -145 && z > 10 && z < 80) return true;
  return false;
}

function openingOffset(traveled, sign) {
  const out = smoothstep(0, 40, traveled) * (1 - smoothstep(170, 300, traveled));
  const back = smoothstep(210, 340, traveled) * (1 - smoothstep(520, 760, traveled));
  return sign * (out * 1.55 - back * 1.45);
}

function meanderArm(start, prev, seed) {
  let x = start.x;
  let z = start.z;
  const base = Math.atan2(start.x - prev.x, start.z - prev.z);
  const sign = seed < 12 ? 1 : -1;
  let offset = 0;
  const pts = [];
  let traveled = 0;
  const step = 12;
  while (Math.hypot(x, z) < 8100 && traveled < 18000) {
    const valley = (noise1(traveled * 0.00008 + seed * 2.2) - 0.5) * 0.35 * smoothstep(900, 1800, traveled);
    const raw = (noise1(traveled * 0.00235 + seed) - 0.5) * 6.4
      + (noise1(traveled * 0.0051 + seed * 4.4) - 0.5) * 2.2;
    const desired = openingOffset(traveled, sign) + clamp(raw, -1.15, 1.15) * smoothstep(760, 1280, traveled);
    const maxStep = 0.022 * step;
    offset += clamp(desired - offset, -maxStep, maxStep);
    let heading = base + valley + offset;
    let nx = x + Math.sin(heading) * step;
    let nz = z + Math.cos(heading) * step;
    if (courseBlocked(nx, nz)) {
      offset *= 0.45;
      heading = base;
      nx = x + Math.sin(heading) * step;
      nz = z + Math.cos(heading) * step;
    }
    x = nx;
    z = nz;
    traveled += step;
    pts.push(new THREE.Vector3(x, 0, z));
  }
  return pts;
}

const legacyCurve = new THREE.CatmullRomCurve3(
  extendStream(extendStream(streamCore, -1), 1),
  false,
  'catmullrom',
  0.16,
);
const legacy = legacyCurve.getSpacedPoints(1680);

function nearestLegacy(target) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < legacy.length; i += 1) {
    const d = (legacy[i].x - target.x) ** 2 + (legacy[i].z - target.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const northJoin = nearestLegacy(streamCore[3]);
const southJoin = nearestLegacy(streamCore[6]);
const northSeed = 15 * 0.47 + 0.15;
const northArm = meanderArm(legacy[northJoin], legacy[northJoin + 1], northSeed);
const southArm = meanderArm(legacy[southJoin], legacy[southJoin - 1], northSeed + 11.3);

export const STREAM = northArm.reverse().concat(legacy.slice(northJoin, southJoin + 1), southArm);

export const PATHS = [
  [
    [18, -46],
    [18, -10],
    [18, 12],
    [18, 36],
    [18, 58],
  ],
  [
    [18, 12],
    [48, 12],
    [74, 13],
    [98, 14],
    [132, 16],
    [150, 16],
  ],
  [
    [18, -10],
    [6, -16],
    [-14, -36],
    [-18, -58],
    [-16, -72],
  ],
  [
    [18, 36],
    [44, 40],
    [68, 42],
    [100, 40],
    [116, 58],
    [140, 64],
  ],
  [
    [18, -26],
    [-28, -26],
    [-28, -32],
    [-28, -56],
    [-28, -80],
  ],
  [
    [-28, -26],
    [-28, -8],
  ],
].map((path) => path.map(([x, z]) => new THREE.Vector3(x, 0, z)));

const HOUSE_PLACES = [
  { name: 'north', x: 18, z: -64, w: 10, d: 7.5, faceX: 18, faceZ: -46, style: 'house', wall: '#f4efe6', roof: '#d5d8dc' },
  { name: 'south', x: 18, z: 76, w: 10, d: 7.5, faceX: 18, faceZ: 58, style: 'house', wall: '#f6f1e6', roof: '#cfd3d8' },
  { name: 'back1', x: -46, z: -8, w: 8, d: 6.5, faceX: -28, faceZ: -8, style: 'high', wall: '#f4efe6', roof: '#d5d8dc' },
  { name: 'back2', x: -46, z: -32, w: 8, d: 6.5, faceX: -28, faceZ: -32, style: 'tall', wall: '#f1eadf', roof: '#cfd3d8' },
  { name: 'back3', x: -46, z: -56, w: 8, d: 6.5, faceX: -28, faceZ: -56, style: 'tall', wall: '#efe6d8', roof: '#c8ccd1' },
  { name: 'back4', x: -46, z: -80, w: 8, d: 6.5, faceX: -28, faceZ: -80, style: 'tall', wall: '#f6f1e6', roof: '#d8dce0' },
  { name: 'se1', x: 58, z: 60, w: 8, d: 6.5, faceX: 52, faceZ: 40.67, style: 'high', wall: '#f3eee4', roof: '#c5c9ce' },
  { name: 'se2', x: 112, z: 76, w: 8, d: 6.5, faceX: 116, faceZ: 58, style: 'tall', wall: '#efe6d8', roof: '#cfd3d8' },
  { name: 'se3', x: 136, z: 82, w: 8, d: 6.5, faceX: 140, faceZ: 64, style: 'high', wall: '#f7f2e8', roof: '#d2d6da' },
  { name: 'eastshop', x: 150, z: -2, w: 8, d: 6.5, faceX: 150, faceZ: 16, style: 'shop', wall: '#f4efe6', roof: '#c8ccd1', shop: '#2f5a3a' },
  { name: 'east2', x: 132, z: 34, w: 8, d: 6.5, faceX: 132, faceZ: 16, style: 'tall', wall: '#f1eadf', roof: '#d5d8dc' },
  { name: 'cap', x: 168, z: 16, w: 8, d: 6.5, faceX: 150, faceZ: 16, style: 'house', wall: '#f6f1e6', roof: '#c5c9ce' },
  { name: 'e1', x: 36, z: -36, w: 8, d: 6.5, faceX: 18, faceZ: -36, style: 'tall', wall: '#f4eee6', roof: '#d8dce0' },
  { name: 'e2', x: 36, z: -14, w: 8, d: 6.5, faceX: 18, faceZ: -14, style: 'high', wall: '#f1eadf', roof: '#d5d8dc' },
  { name: 'e3', x: 36, z: 28, w: 8, d: 6.5, faceX: 18, faceZ: 28, style: 'tall', wall: '#efe6d8', roof: '#c8ccd1' },
  { name: 'e4', x: 36, z: 56, w: 8, d: 6.5, faceX: 18, faceZ: 56, style: 'tall', wall: '#f6f1e6', roof: '#e0e3e6' },
  { name: 'w1', x: 2, z: -46, w: 8, d: 6.5, faceX: 18, faceZ: -46, style: 'tall', wall: '#f3eee4', roof: '#c5c9ce' },
  { name: 'w2', x: 2, z: -6, w: 8, d: 6.5, faceX: 18, faceZ: -6, style: 'high', wall: '#efe6d8', roof: '#cfd3d8' },
  { name: 'w3', x: 0, z: 30, w: 8, d: 6.5, faceX: 18, faceZ: 30, style: 'tall', wall: '#f4efe6', roof: '#d8dce0' },
  { name: 'w4', x: 0, z: 54, w: 8, d: 6.5, faceX: 18, faceZ: 54, style: 'high', wall: '#f7f2e8', roof: '#c8ccd1' },
  { name: 'tea', x: 50, z: -4, w: 8, d: 6.5, faceX: 50, faceZ: 12, style: 'shop', wall: '#f7f2e8', roof: '#d2d6da', shop: '#24386a' },
  { name: 'cloth', x: 70, z: -4, w: 8, d: 6.5, faceX: 70, faceZ: 13, style: 'shop', wall: '#f3eee4', roof: '#d5d8dc', shop: '#c4473c' },
  { name: 'inn', x: 90, z: -6, w: 10, d: 7, faceX: 90, faceZ: 14, style: 'inn', wall: '#f6f1e6', roof: '#c5c9ce', shop: '#c4893a' },
  { name: 'rice', x: 54, z: 30, w: 8, d: 6.5, faceX: 54, faceZ: 12, style: 'shop', wall: '#efe6d8', roof: '#e0e3e6', shop: '#2f5a3a' },
  { name: 'wood', x: 74, z: 30, w: 8, d: 6.5, faceX: 74, faceZ: 13, style: 'shop', wall: '#f1eadf', roof: '#c8ccd1', shop: '#24386a' },
  { name: 'side', x: 100, z: 32, w: 8, d: 6.5, faceX: 98, faceZ: 14, style: 'high', wall: '#f4efe6', roof: '#cfd3d8' },
  { name: 'endshop', x: 114, z: 4, w: 8, d: 6.5, faceX: 113.36, faceZ: 14.9, style: 'shop', wall: '#f7f2e8', roof: '#d2d6da', shop: '#8d3d4a' },
  { name: 'lane', x: 86, z: 50, w: 8, d: 6.5, faceX: 85.43, faceZ: 40.91, style: 'high', wall: '#f4efe6', roof: '#c8ccd1' },
  { name: 'n1', x: 31.5, z: -0.57, w: 8, d: 6.5, faceX: 18, faceZ: -0.57, style: 'tall', wall: '#f6f1e6', roof: '#d5d8dc' },
  { name: 'n2', x: 112.75, z: 26.89, w: 8, d: 6.5, faceX: 113.45, faceZ: 14.91, style: 'high', wall: '#efe6d8', roof: '#cfd3d8' },
  { name: 'n3', x: 126.61, z: 2.16, w: 8, d: 6.5, faceX: 125.82, faceZ: 15.64, style: 'high', wall: '#f3eee4', roof: '#c8ccd1' },
  { name: 'n4', x: 147, z: 29.5, w: 8, d: 6.5, faceX: 147, faceZ: 16, style: 'tall', wall: '#f7f2e8', roof: '#d2d6da' },
  { name: 'n5', x: -12.33, z: -11, w: 8, d: 6.5, faceX: -0.67, faceZ: -22.67, style: 'high', wall: '#f1eadf', roof: '#c5c9ce' },
  { name: 'n6', x: -4.14, z: -59.59, w: 8, d: 6.5, faceX: -17.5, faceZ: -61.5, style: 'high', wall: '#f4efe6', roof: '#d8dce0' },
  { name: 'n7', x: 72.04, z: 55.27, w: 8, d: 6.5, faceX: 71.2, faceZ: 41.8, style: 'high', wall: '#efe6d8', roof: '#cfd3d8' },
  { name: 'n8', x: 116.97, z: 41.03, w: 8, d: 6.5, faceX: 108, faceZ: 49, style: 'tall', wall: '#f6f1e6', roof: '#c8ccd1' },
  { name: 'n9', x: 99.91, z: 60.22, w: 8, d: 6.5, faceX: 110, faceZ: 51.25, style: 'tall', wall: '#f3eee4', roof: '#d5d8dc' },
  { name: 'n10', x: 131.27, z: 47.9, w: 8, d: 6.5, faceX: 128, faceZ: 61, style: 'high', wall: '#f7f2e8', roof: '#d2d6da' },
  { name: 'n11', x: 29.65, z: -50.53, w: 8, d: 6.5, faceX: 18, faceZ: -46, style: 'high', wall: '#f1eadf', roof: '#c5c9ce' },
  { name: 'n12', x: -3.83, z: -74.84, w: 8, d: 6.5, faceX: -16, faceZ: -72, style: 'high', wall: '#f4efe6', roof: '#d8dce0' },
  { name: 'n13', x: 147.22, z: 53.8, w: 8, d: 6.5, faceX: 140, faceZ: 64, style: 'tall', wall: '#efe6d8', roof: '#cfd3d8' },
];

export const HOUSES = HOUSE_PLACES.map((house) => ({
  ...house,
  rot: Math.atan2(house.faceX - house.x, house.faceZ - house.z),
}));

function buildIndex(points, cell = 36) {
  const map = new Map();
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = [];
      map.set(key, bucket);
    }
    bucket.push(p);
  }
  return { map, cell, points };
}

const streamIndex = buildIndex(STREAM, 32);
const pathPoints = PATHS.flat();
const pathIndex = buildIndex(pathPoints, 28);

function nearest(index, x, z) {
  const { map, cell } = index;
  const cx = Math.floor(x / cell);
  const cz = Math.floor(z / cell);
  let best = Infinity;
  for (let ring = 0; ring <= 3; ring += 1) {
    for (let iz = -ring; iz <= ring; iz += 1) {
      for (let ix = -ring; ix <= ring; ix += 1) {
        if (ring !== 0 && Math.max(Math.abs(ix), Math.abs(iz)) !== ring) continue;
        const bucket = map.get(`${cx + ix},${cz + iz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const p = bucket[i];
          const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d < best) best = d;
        }
      }
    }
    if (best < Infinity) {
      const reach = (ring + 1) * cell;
      if (best <= reach * reach) return Math.sqrt(best);
    }
  }
  return 9999;
}

export function distToStream(x, z) {
  return nearest(streamIndex, x, z);
}

export function distToPath(x, z) {
  return nearest(pathIndex, x, z);
}

function localOf(x, z, rect) {
  const dx = x - rect.x;
  const dz = z - rect.z;
  const c = Math.cos(-rect.rot);
  const s = Math.sin(-rect.rot);
  return {
    x: dx * c - dz * s,
    z: dx * s + dz * c,
  };
}

export function clearanceToRects(x, z, rects, pad = 0) {
  let best = Infinity;
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    const p = localOf(x, z, rect);
    const hx = rect.w * 0.5 + pad;
    const hz = rect.d * 0.5 + pad;
    const ox = Math.abs(p.x) - hx;
    const oz = Math.abs(p.z) - hz;
    const outside = Math.hypot(Math.max(ox, 0), Math.max(oz, 0));
    const inside = Math.min(Math.max(ox, oz), 0);
    const dist = outside + inside;
    if (dist < best) best = dist;
  }
  return best;
}

export function bridgeSite() {
  const targetX = -92;
  const targetZ = 28;
  let best = 0;
  let bestD = Infinity;
  for (let i = 1; i < STREAM.length - 1; i += 1) {
    const p = STREAM[i];
    const d = (p.x - targetX) ** 2 + (p.z - targetZ) ** 2;
    if (d > 160 * 160) continue;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = STREAM[best];
  const a = STREAM[best - 1];
  const b = STREAM[best + 1];
  const tangent = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x);
  return {
    x: p.x,
    z: p.z,
    tangent,
    side,
    length: 32,
    width: 3.6,
  };
}

export const BRIDGE = bridgeSite();

export function streamFrame(i) {
  const p = STREAM[i];
  const a = STREAM[Math.max(0, i - 1)];
  const b = STREAM[Math.min(STREAM.length - 1, i + 1)];
  const tx = b.x - a.x;
  const tz = b.z - a.z;
  const len = Math.hypot(tx, tz) || 1;
  return {
    x: p.x,
    z: p.z,
    tx: tx / len,
    tz: tz / len,
    sx: -tz / len,
    sz: tx / len,
  };
}
