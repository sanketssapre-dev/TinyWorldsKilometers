import * as THREE from 'three';
import { clamp } from './noise.js';

export const WATER_Y = 0.55;
export const INNER_REACH = 520;

const streamCurve = new THREE.CatmullRomCurve3(
  [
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
  ],
  false,
  'catmullrom',
  0.18,
);

export const STREAM = streamCurve.getSpacedPoints(360);

export const PATHS = [
  [
    [12, 250],
    [28, 160],
    [24, 96],
    [46, 40],
    [76, -4],
    [104, -18],
    [132, -48],
    [92, -120],
  ],
  [
    [24, 96],
    [-6, 74],
    [-52, 44],
    [-98, 18],
    [-140, -8],
  ],
  [
    [28, 160],
    [76, 140],
    [122, 108],
    [168, 82],
    [196, 52],
  ],
  [
    [76, -4],
    [56, -52],
    [34, -96],
  ],
].map((path) => path.map(([x, z]) => new THREE.Vector3(x, 0, z)));

export const HOUSES = [
  { name: 'main', x: 72, z: -4, rot: -0.06, w: 26, d: 11.2 },
  { name: 'wing', x: 96, z: 8, rot: -0.05, w: 18, d: 10 },
  { name: 'annex', x: 54, z: 14, rot: 0.42, w: 11, d: 8.2 },
  { name: 'south', x: 124, z: 48, rot: 0.55, w: 13, d: 9 },
  { name: 'west', x: -102, z: -42, rot: -1.35, w: 12, d: 8.2 },
  { name: 'north', x: 36, z: -82, rot: -0.7, w: 11, d: 7.8 },
  { name: 'store', x: 112, z: -28, rot: 0.62, w: 7.4, d: 5.8 },
];

export const FIELDS = [
  { x: 138, z: 96, w: 40, d: 26, rot: 0.12 },
  { x: 176, z: 72, w: 30, d: 22, rot: -0.18 },
  { x: 116, z: 132, w: 32, d: 22, rot: 0.28 },
  { x: 156, z: 122, w: 26, d: 20, rot: 0.05 },
];

export const YARDS = [
  { x: 78, z: 16, w: 36, d: 16, rot: -0.05 },
  { x: -102, z: -28, w: 16, d: 12, rot: -1.35 },
];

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
  for (let ring = 0; ring <= 10; ring += 1) {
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
  return Math.sqrt(best);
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

export function rectFactor(x, z, rect, margin = 0) {
  const p = localOf(x, z, rect);
  const ax = Math.abs(p.x) / (rect.w * 0.5 + margin);
  const az = Math.abs(p.z) / (rect.d * 0.5 + margin);
  return Math.max(ax, az);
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

export function fieldFactor(x, z) {
  let best = 0;
  for (let i = 0; i < FIELDS.length; i += 1) {
    const k = rectFactor(x, z, FIELDS[i], 0.6);
    if (k < 1) best = Math.max(best, 1 - smooth01(clamp((k - 0.86) / 0.14, 0, 1)));
  }
  return best;
}

export function yardFactor(x, z) {
  let best = 0;
  for (let i = 0; i < YARDS.length; i += 1) {
    const k = rectFactor(x, z, YARDS[i], 1.5);
    if (k < 1) best = Math.max(best, 1 - smooth01(clamp((k - 0.75) / 0.25, 0, 1)));
  }
  return best;
}

function smooth01(t) {
  return t * t * (3 - 2 * t);
}

export function bridgeSite() {
  const targetX = -92;
  const targetZ = 28;
  let best = 0;
  let bestD = Infinity;
  for (let i = 1; i < STREAM.length - 1; i += 1) {
    const p = STREAM[i];
    const d = (p.x - targetX) ** 2 + (p.z - targetZ) ** 2;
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
    length: 24,
    width: 3.5,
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
