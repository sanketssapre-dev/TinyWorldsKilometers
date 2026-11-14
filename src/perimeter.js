import * as THREE from 'three';
import { HOUSES } from './layout.js';

// A creator overlay. It does not light the village or change how people walk.
const CLEAR = 8 * 3;
const FENCE_H = 0.42 + 6.55 + 2.85;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FENCE_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  float rail = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
  rail = max(rail, smoothstep(0.08, 0.0, vUv.y));
  float scan = 0.72 + 0.28 * sin(vUv.y * 48.0 - uTime * 1.4);
  float pulse = 0.84 + 0.16 * sin(uTime * 0.7);
  vec3 neon = vec3(0.35, 0.95, 1.0);
  float glow = (0.28 + 0.72 * rail) * scan * pulse;
  gl_FragColor = vec4(neon * glow, 0.22 + 0.7 * rail);
  #include <colorspace_fragment>
}
`;

const BAND_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float pulse = 0.8 + 0.2 * sin(uTime * 0.7);
  vec3 neon = vec3(0.4, 0.9, 1.0);
  gl_FragColor = vec4(neon * edge * pulse, 0.55);
  #include <colorspace_fragment>
}
`;

export function createPerimeter(scene, terrain) {
  const loop = buildLoop(HOUSES);
  const uTime = { value: 0 };
  const fenceMat = neonMaterial(FENCE_FRAG, uTime);
  const bandMat = neonMaterial(BAND_FRAG, uTime);
  const fence = new THREE.Mesh(fenceGeometry(loop, terrain), fenceMat);
  const band = new THREE.Mesh(bandGeometry(loop, terrain), bandMat);
  fence.name = 'creator-fence';
  band.name = 'creator-fence-band';
  fence.renderOrder = 6;
  band.renderOrder = 5;
  scene.add(fence, band);
  return {
    update(seconds) {
      uTime.value = seconds;
    },
  };
}

function neonMaterial(fragmentShader, uTime) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: VERT,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
}

function fenceGeometry(loop, terrain) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const n = loop.length;
  for (let i = 0; i < n; i += 1) {
    const p = loop[i];
    const y = terrain.sampleHeight(p.x, p.z);
    positions.push(p.x, y + 0.15, p.z, p.x, y + 0.15 + FENCE_H, p.z);
    uvs.push(0, 0, 0, 1);
  }
  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return sheet(positions, uvs, indices);
}

function bandGeometry(loop, terrain) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const n = loop.length;
  const half = 1.1;
  for (let i = 0; i < n; i += 1) {
    const p = loop[i];
    const prev = loop[(i - 1 + n) % n];
    const next = loop[(i + 1) % n];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const y = terrain.sampleHeight(p.x, p.z) + 0.2;
    positions.push(p.x - dz * half, y, p.z + dx * half, p.x + dz * half, y, p.z - dx * half);
    uvs.push(0, 0, 1, 0);
  }
  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return sheet(positions, uvs, indices);
}

function sheet(positions, uvs, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function buildLoop(houses) {
  const corners = [];
  for (let i = 0; i < houses.length; i += 1) corners.push(...houseCorners(houses[i]));
  const hull = convexHull(corners);
  const loop = resample(roundedOffset(signedArea(hull) < 0 ? hull.reverse() : hull, CLEAR + 0.6), 4);
  return expandToClear(loop, CLEAR);
}

function houseCorners(house) {
  const c = Math.cos(house.rot);
  const s = Math.sin(house.rot);
  const hw = house.w * 0.5;
  const hd = house.d * 0.5;
  return [[hw, hd], [hw, -hd], [-hw, hd], [-hw, -hd]].map(([lx, lz]) => ({
    x: house.x + lx * c + lz * s,
    z: house.z - lx * s + lz * c,
  }));
}

function convexHull(points) {
  const pts = points.slice().sort((a, b) => a.x - b.x || a.z - b.z);
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lower = [];
  for (let i = 0; i < pts.length; i += 1) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) lower.pop();
    lower.push(pts[i]);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) upper.pop();
    upper.push(pts[i]);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function roundedOffset(hull, distance) {
  const n = hull.length;
  const out = [];
  const step = 2.5 * Math.PI / 180;
  for (let i = 0; i < n; i += 1) {
    const prev = hull[(i - 1 + n) % n];
    const cur = hull[i];
    const next = hull[(i + 1) % n];
    const n1 = outward(prev, cur);
    const n2 = outward(cur, next);
    let a0 = Math.atan2(n1.z, n1.x);
    let a1 = Math.atan2(n2.z, n2.x);
    let sweep = a1 - a0;
    while (sweep <= -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    const count = Math.max(1, Math.ceil(Math.abs(sweep) / step));
    for (let s = 0; s < count; s += 1) {
      const a = a0 + sweep * (s / count);
      out.push({ x: cur.x + Math.cos(a) * distance, z: cur.z + Math.sin(a) * distance });
    }
  }
  return out;
}

function outward(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dz / len, z: -dx / len };
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    area += p.x * q.z - q.x * p.z;
  }
  return area;
}

function resample(points, spacing) {
  const n = points.length;
  let length = 0;
  const seg = [];
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    seg.push(d);
    length += d;
  }
  const count = Math.max(12, Math.round(length / spacing));
  const step = length / count;
  const out = [];
  let acc = 0;
  let index = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * step;
    while (acc + seg[index] < target && index < n - 1) {
      acc += seg[index];
      index += 1;
    }
    const edge = seg[index] || 1;
    const t = Math.max(0, Math.min(1, (target - acc) / edge));
    const a = points[index];
    const b = points[(index + 1) % n];
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return out.length > 2 ? out : points;
}

function expandToClear(points, target) {
  const center = centroid(points);
  let deficit = 0;
  for (let i = 0; i < points.length; i += 1) {
    deficit = Math.max(deficit, target - clearance(points[i].x, points[i].z));
  }
  if (deficit <= 0) return points;
  return points.map((p) => {
    let dx = p.x - center.x;
    let dz = p.z - center.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    return { x: p.x + dx * (deficit + 0.2), z: p.z + dz * (deficit + 0.2) };
  });
}

function centroid(points) {
  let x = 0;
  let z = 0;
  for (let i = 0; i < points.length; i += 1) {
    x += points[i].x;
    z += points[i].z;
  }
  return { x: x / points.length, z: z / points.length };
}

function clearance(x, z) {
  let best = Infinity;
  for (let i = 0; i < HOUSES.length; i += 1) {
    const house = HOUSES[i];
    const dx = x - house.x;
    const dz = z - house.z;
    const c = Math.cos(house.rot);
    const s = Math.sin(house.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const ox = Math.abs(lx) - house.w * 0.5;
    const oz = Math.abs(lz) - house.d * 0.5;
    const dist = Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) + Math.min(Math.max(ox, oz), 0);
    if (dist < best) best = dist;
  }
  return best;
}
