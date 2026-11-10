import * as THREE from 'three';
import { createLitMaterial } from './shaders.js';
import { fbm, lerp, smoothstep } from './noise.js';
import {
  BRIDGE,
  WATER_Y,
  distToPath,
  distToStream,
  fieldFactor,
  yardFactor,
} from './layout.js';

const color = new THREE.Color();

function baseHeight(x, z) {
  const d = Math.hypot(x, z);
  let y = (fbm(x * 0.0031, z * 0.0031, 5) - 0.5) * 8.2;
  y += (fbm(x * 0.011 + 8, z * 0.011, 3) - 0.5) * 2.1;
  const outer = smoothstep(420, 1700, d);
  y += outer * (4 + fbm(x * 0.0016, z * 0.0016, 3) * 14);
  y += smoothstep(1800, 3200, d) * 8;
  return y;
}

function carvedHeight(x, z) {
  let y = baseHeight(x, z);
  const d = distToStream(x, z);
  const carve = Math.exp(-(d * d) / (2 * 11.5 * 11.5));
  const bed = WATER_Y - 0.42;
  y = lerp(y, Math.min(y, bed), Math.min(1, carve * 1.15));

  const path = distToPath(x, z);
  const pathT = smoothstep(7.5, 2.2, path);
  y -= pathT * 0.12;

  const bank = WATER_Y + 0.42;
  y = flattenToward(x, z, y, BRIDGE.x + BRIDGE.side.x * 11, BRIDGE.z + BRIDGE.side.z * 11, 8, bank, 0.9);
  y = flattenToward(x, z, y, BRIDGE.x - BRIDGE.side.x * 11, BRIDGE.z - BRIDGE.side.z * 11, 8, bank, 0.9);
  return y;
}

function flattenToward(x, z, y, cx, cz, radius, target, amount) {
  const d = Math.hypot(x - cx, z - cz);
  const t = smoothstep(radius, radius * 0.35, d) * amount;
  return lerp(y, target, t);
}

const pads = [];

function rememberPad(rect, y, radiusScale = 1) {
  pads.push({
    x: rect.x,
    z: rect.z,
    rot: rect.rot,
    hw: rect.w * 0.55 * radiusScale,
    hd: rect.d * 0.55 * radiusScale,
    y,
  });
}

function applyPads(x, z, y) {
  let result = y;
  for (let i = 0; i < pads.length; i += 1) {
    const pad = pads[i];
    const dx = x - pad.x;
    const dz = z - pad.z;
    const c = Math.cos(-pad.rot);
    const s = Math.sin(-pad.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const k = Math.max(Math.abs(lx) / pad.hw, Math.abs(lz) / pad.hd);
    if (k < 1) {
      const t = 1 - smoothstep(0.62, 1, k);
      result = lerp(result, pad.y, t);
    }
  }
  return result;
}

function preparePads(layoutRects) {
  for (let i = 0; i < layoutRects.length; i += 1) {
    const rect = layoutRects[i];
    rememberPad(rect, carvedHeight(rect.x, rect.z), 1.35);
  }
}

export function createTerrain(scene, houses, fields) {
  preparePads(houses);
  preparePads(fields);

  function sampleHeight(x, z) {
    return applyPads(x, z, carvedHeight(x, z));
  }

  const material = createLitMaterial({
    wind: 0,
    detail: 1,
    cloud: 0.85,
    speckle: 0,
    nightShift: 0.08,
  });
  const geometry = buildGeometry(sampleHeight);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);

  addMountains(scene, sampleHeight);
  return { sampleHeight, mesh };
}

function buildAxis(innerExtent, outerExtent, nInner, nOuter) {
  const axis = [];
  for (let i = 0; i <= nOuter; i += 1) {
    axis.push(-outerExtent + ((outerExtent - innerExtent) * i) / nOuter);
  }
  for (let i = 1; i <= nInner; i += 1) {
    axis.push(-innerExtent + (2 * innerExtent * i) / nInner);
  }
  for (let i = 1; i <= nOuter; i += 1) {
    axis.push(innerExtent + ((outerExtent - innerExtent) * i) / nOuter);
  }
  return axis;
}

function buildGeometry(sampleHeight) {
  const xs = buildAxis(860, 3400, 230, 22);
  const zs = xs;
  const positions = [];
  const colors = [];
  const indices = [];
  const stride = xs.length;

  for (let iz = 0; iz < zs.length; iz += 1) {
    for (let ix = 0; ix < xs.length; ix += 1) {
      const x = xs[ix];
      const z = zs[iz];
      const y = sampleHeight(x, z);
      positions.push(x, y, z);
      writeColor(colors, x, z, y);
    }
  }

  const nx = xs.length - 1;
  const nz = zs.length - 1;
  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function writeColor(colors, x, z, y) {
  const n = fbm(x * 0.02, z * 0.02, 3);
  const n2 = fbm(x * 0.007 + 4, z * 0.007, 2);
  let r = lerp(0.42, 0.54, n);
  let g = lerp(0.55, 0.68, n2);
  let b = lerp(0.24, 0.32, n * 0.6);

  const patch = smoothstep(0.55, 0.8, n2);
  r = lerp(r, 0.55, patch * 0.45);
  g = lerp(g, 0.58, patch * 0.25);
  b = lerp(b, 0.28, patch * 0.2);

  const pathT = smoothstep(9.5, 2.6, distToPath(x, z));
  r = lerp(r, 0.68, pathT);
  g = lerp(g, 0.58, pathT);
  b = lerp(b, 0.38, pathT);

  const yard = yardFactor(x, z);
  r = lerp(r, 0.7, yard * 0.65);
  g = lerp(g, 0.62, yard * 0.65);
  b = lerp(b, 0.42, yard * 0.65);

  const field = fieldFactor(x, z);
  r = lerp(r, 0.48, field);
  g = lerp(g, 0.4, field);
  b = lerp(b, 0.24, field);

  const bank = smoothstep(22, 6, distToStream(x, z));
  r = lerp(r, 0.42, bank * 0.7);
  g = lerp(g, 0.38, bank * 0.65);
  b = lerp(b, 0.24, bank * 0.4);

  const far = smoothstep(480, 2200, Math.hypot(x, z));
  r = lerp(r, 0.55, far * 0.4);
  g = lerp(g, 0.64, far * 0.28);
  b = lerp(b, 0.6, far * 0.5);
  if (y < WATER_Y + 0.15) {
    r = lerp(r, 0.32, 0.45);
    g = lerp(g, 0.36, 0.35);
    b = lerp(b, 0.3, 0.3);
  }

  color.setRGB(r, g, b, THREE.SRGBColorSpace);
  colors.push(color.r, color.g, color.b);
}

function addMountains(scene, sampleHeight) {
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8fa89a'),
    roughness: 1,
    metalness: 0,
  });
  const farMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a9bbb4'),
    roughness: 1,
    metalness: 0,
  });

  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2 + 0.17;
    const dist = 1750 + (i % 4) * 280 + ((i * 47) % 220);
    const x = Math.sin(angle) * dist;
    const z = -Math.cos(angle) * dist * (i % 2 === 0 ? 1 : 0.92);
    const north = z < -200 ? 1.28 : 1;
    const height = (55 + (i % 6) * 22 + (i % 3) * 16) * north;
    const radius = 420 + (i % 5) * 90;
    const geo = hillGeometry(radius, height);
    const mesh = new THREE.Mesh(geo, dist > 2100 ? farMaterial : material);
    mesh.position.set(x, Math.min(sampleHeight(x, z), 6) - 4, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function hillGeometry(radius, height) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 18, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const d = Math.min(1, Math.hypot(x, y) / radius);
    const ridge = Math.sin(x * 0.02) * Math.cos(y * 0.017) * 0.12;
    const h = (1 - d * d) ** 2 * height * (0.9 + ridge);
    pos.setZ(i, Math.max(0, h));
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}
