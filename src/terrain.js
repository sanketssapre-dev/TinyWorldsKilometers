import * as THREE from 'three';
import { createLitMaterial } from './shaders.js';
import { fbm, lerp, smoothstep } from './noise.js';
import {
  WATER_Y,
  distToPath,
  distToStream,
} from './layout.js';

const color = new THREE.Color();

const HAMLET_Y = 0.4;

function hamletWeight(x, z) {
  return smoothstep(430, 210, Math.hypot(x - 18, z - 12));
}

function baseHeight(x, z) {
  const d = Math.hypot(x, z);
  let y = (fbm(x * 0.0031, z * 0.0031, 5) - 0.5) * 8.2;
  y += (fbm(x * 0.011 + 8, z * 0.011, 3) - 0.5) * 2.1;
  const outer = smoothstep(420, 1700, d);
  y += outer * (4 + fbm(x * 0.0016, z * 0.0016, 3) * 14);
  y += smoothstep(1800, 3200, d) * 8;
  return lerp(y, HAMLET_Y, hamletWeight(x, z));
}

function carvedHeight(x, z) {
  let y = baseHeight(x, z);
  const d = distToStream(x, z);
  const sigma = 13 + smoothstep(680, 2200, Math.hypot(x, z)) * 14;
  const carve = Math.exp(-(d * d) / (2 * sigma * sigma));
  const bed = WATER_Y - 0.42;
  y = lerp(y, Math.min(y, bed), Math.min(1, carve * 1.25));

  const path = distToPath(x, z);
  const pathT = smoothstep(4.6, 1.3, path);
  y = lerp(y, streetGrade(x, z), pathT * 0.88);
  return y;
}

function streetGrade(x, z) {
  let y = (fbm(x * 0.0024, z * 0.0024, 3) - 0.5) * 5.2;
  y += smoothstep(520, 1600, Math.hypot(x, z)) * 3;
  return lerp(y, HAMLET_Y, hamletWeight(x, z));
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

export function createTerrain(scene, houses) {
  preparePads(houses);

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
  const snowDay = new THREE.Color('#ffffff');
  const snowNight = new THREE.Color('#8fa0b4');
  return {
    sampleHeight,
    mesh,
    washSnow(night) {
      if (!fujiSnow) return;
      fujiSnow.color.copy(snowDay).lerp(snowNight, night * night);
    },
  };
}

function fillAxis(axis, from, to, step) {
  for (let x = from; x <= to + step * 0.25; x += step) {
    const value = Math.min(x, to);
    if (axis.length === 0 || value - axis[axis.length - 1] > 0.4) axis.push(value);
    if (value >= to) break;
  }
}

function buildAxes() {
  const xs = [];
  fillAxis(xs, -3400, -900, 64);
  fillAxis(xs, -900, 900, 8);
  fillAxis(xs, 908, 1200, 16);
  fillAxis(xs, 1248, 3400, 48);
  const zs = [];
  fillAxis(zs, -3400, -900, 16);
  fillAxis(zs, -900, 900, 8);
  fillAxis(zs, 908, 3400, 16);
  return { xs, zs };
}

function buildGeometry(sampleHeight) {
  const { xs, zs } = buildAxes();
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

  const pathT = smoothstep(3.6, 1.7, distToPath(x, z));
  r = lerp(r, 0.46, pathT * 0.5);
  g = lerp(g, 0.42, pathT * 0.45);
  b = lerp(b, 0.3, pathT * 0.4);

  const bankExtra = smoothstep(680, 2000, Math.hypot(x, z)) * 14;
  const bank = smoothstep(26 + bankExtra, 9 + bankExtra * 0.35, distToStream(x, z));
  r = lerp(r, 0.55, bank * 0.72);
  g = lerp(g, 0.5, bank * 0.58);
  b = lerp(b, 0.36, bank * 0.42);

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
    if (distToStream(x, z) < radius * 0.62) continue;
    if (i === 17) {
      addFuji(scene, sampleHeight, x, z);
      continue;
    }
    const geo = hillGeometry(radius, height);
    const mesh = new THREE.Mesh(geo, dist > 2100 ? farMaterial : material);
    mesh.position.set(x, Math.min(sampleHeight(x, z), 6) - 4, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

let fujiSnow = null;

function addFuji(scene, sampleHeight, hillX, hillZ) {
  const len = Math.hypot(hillX, hillZ) || 1;
  const dist = 2800;
  const x = (hillX / len) * dist;
  const z = (hillZ / len) * dist;
  const height = 430;
  const radius = 925;
  const toward = Math.atan2(-z, -x);
  const geo = fujiGeometry(radius, height, toward + 0.95);
  const y = Math.min(sampleHeight(x, z), 4) - 12;
  const rock = new THREE.Mesh(geo.rock, new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
  }));
  const snow = new THREE.Mesh(geo.snow, new THREE.MeshBasicMaterial({
    color: '#ffffff',
    vertexColors: true,
    fog: false,
    transparent: true,
    depthWrite: false,
  }));
  rock.position.set(x, y, z);
  snow.position.set(x, y, z);
  rock.receiveShadow = true;
  snow.renderOrder = 2;
  rock.name = 'fuji';
  snow.name = 'fuji-snow';
  fujiSnow = snow.material;
  scene.add(rock, snow);
}

function fujiGeometry(radius, height, hoeiA) {
  const rings = 70;
  const sectors = 96;
  const positions = [];
  const colors = [];
  const indices = [];
  const rock = new THREE.Color().setRGB(0.28, 0.31, 0.36, THREE.SRGBColorSpace);
  const snowWhite = new THREE.Color().setRGB(0.98, 0.99, 1, THREE.SRGBColorSpace);
  const snowShade = new THREE.Color().setRGB(0.8, 0.86, 0.92, THREE.SRGBColorSpace);
  const tint = new THREE.Color();
  const snowTint = new THREE.Color();
  const lifts = [];
  const snowLine = [];
  const snowColors = [];

  function wrap(delta) {
    let d = delta;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function cone(r) {
    const rim = 0.05;
    if (r <= rim) {
      const u = r / rim;
      return height * (0.946 + 0.054 * Math.sin(u * Math.PI * 0.5));
    }
    const t = (r - rim) / (1 - rim);
    return height * (1 - t) ** 1.42;
  }

  function push(px, pz) {
    const d = Math.hypot(px, pz);
    const r = Math.min(1, d / radius);
    const a = Math.atan2(pz, px);
    let h = cone(r);
    const flank = wrap(a - hoeiA);
    const hoei = Math.exp(-((r - 0.37) ** 2) / (2 * 0.085 * 0.085))
      * Math.exp(-(flank * flank) / (2 * 0.32 * 0.32));
    h += height * 0.12 * hoei;
    h *= 1 + 0.014 * Math.sin(a * 6 + r * 5);
    const lift = h / height;
    const hem = 0.5 * Math.sin(a * 7.0 + 0.6) + 0.35 * Math.sin(a * 13.0 - 1.1);
    const line = 0.46 + hem * 0.018;
    tint.copy(rock);
    tint.offsetHSL(0, 0, hem * 0.02);
    const cover = smoothstep(line - 0.02, line + 0.14, lift);
    snowTint.copy(snowShade);
    snowTint.lerp(snowWhite, cover);
    positions.push(px, Math.max(0, h), pz);
    colors.push(tint.r, tint.g, tint.b);
    snowColors.push(snowTint.r, snowTint.g, snowTint.b, cover);
    lifts.push(lift);
    snowLine.push(line);
  }

  push(0, 0);
  const rows = [[0]];
  let index = 1;
  for (let ring = 1; ring <= rings; ring += 1) {
    const row = [];
    const reach = radius * (ring / rings) ** 1.04;
    for (let s = 0; s < sectors; s += 1) {
      const a = (s / sectors) * Math.PI * 2;
      push(Math.cos(a) * reach, Math.sin(a) * reach);
      row.push(index);
      index += 1;
    }
    const prev = rows[rows.length - 1];
    if (prev.length === 1) {
      for (let s = 0; s < sectors; s += 1) {
        indices.push(prev[0], row[s], row[(s + 1) % sectors]);
      }
    } else {
      for (let s = 0; s < sectors; s += 1) {
        const next = (s + 1) % sectors;
        indices.push(prev[s], row[s], row[next], prev[s], row[next], prev[next]);
      }
    }
    rows.push(row);
  }

  const position = new THREE.Float32BufferAttribute(positions, 3);
  const snowPositions = new Float32Array(positions);
  for (let i = 1; i < snowPositions.length; i += 3) snowPositions[i] += 1.2;
  const rockIndices = [];
  const snowIndices = [];
  function coverAt(vertex) {
    return smoothstep(snowLine[vertex] - 0.02, snowLine[vertex] + 0.14, lifts[vertex]);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    const cover = Math.max(coverAt(a), coverAt(b), coverAt(c));
    if (cover < 0.98) rockIndices.push(a, b, c);
    if (cover > 0.02) snowIndices.push(a, b, c);
  }
  const rockGeo = new THREE.BufferGeometry();
  rockGeo.setAttribute('position', position);
  rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  rockGeo.setIndex(rockIndices);
  rockGeo.computeVertexNormals();
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPositions, 3));
  snowGeo.setAttribute('color', new THREE.Float32BufferAttribute(snowColors, 4));
  snowGeo.setIndex(snowIndices);
  snowGeo.computeVertexNormals();
  return { rock: rockGeo, snow: snowGeo };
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
