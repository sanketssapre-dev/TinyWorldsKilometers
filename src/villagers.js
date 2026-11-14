import * as THREE from 'three';
import { HOUSES, PATHS } from './layout.js';

const people = [];
const SAMURAI_LOOKS = [
  { cloth: '#2a3f62', hakama: '#1a2433' },
  { cloth: '#4a3424', hakama: '#2a2118' },
  { cloth: '#24362c', hakama: '#1c2420' },
  { cloth: '#3a3348', hakama: '#241e2c' },
  { cloth: '#5a2e2a', hakama: '#2c1816' },
  { cloth: '#2c3a44', hakama: '#1a2428' },
  { cloth: '#4a3a28', hakama: '#2a2218' },
  { cloth: '#303428', hakama: '#1c2018' },
];
const GEISHA_LOOKS = [
  { cloth: '#c44755', obi: '#e6d7a8' },
  { cloth: '#f0e2cf', obi: '#9a3d4c' },
  { cloth: '#3f6d8c', obi: '#e4d29a' },
  { cloth: '#8d3d4a', obi: '#d7c48a' },
  { cloth: '#6d3a55', obi: '#ead8a4' },
  { cloth: '#d7c4b0', obi: '#2f4a44' },
  { cloth: '#a33b3b', obi: '#f0e2c4' },
  { cloth: '#2f4f5a', obi: '#e6c98a' },
];

const network = buildNetwork();

export function visitRoute(fromIndex, toIndex) {
  return smoothRoute(shortest(network.nodes, network.doorIds[fromIndex], network.doorIds[toIndex]));
}

export function createVillagers(scene, terrain) {
  const skin = new THREE.MeshStandardMaterial({ color: '#c69674', roughness: 0.62 });
  const pale = new THREE.MeshStandardMaterial({ color: '#f4e7dc', roughness: 0.55 });
  const hair = new THREE.MeshStandardMaterial({ color: '#161311', roughness: 0.45 });
  const black = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c6a15a', roughness: 0.42, metalness: 0.35 });
  const lip = new THREE.MeshStandardMaterial({ color: '#a33b45', roughness: 0.5 });
  const eye = new THREE.MeshStandardMaterial({ color: '#1a1614', roughness: 0.3 });
  const straw = new THREE.MeshStandardMaterial({ color: '#b08958', roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: '#f3f0ea', roughness: 0.7 });

  for (let i = 0; i < 20; i += 1) {
    const look = SAMURAI_LOOKS[i % SAMURAI_LOOKS.length];
    const figure = buildSamurai({
      skin, hair, black, gold, eye, straw, cloth: look.cloth, hakama: look.hakama,
    });
    figure.root.userData.moves = true;
    scene.add(figure.root);
    people.push(makeWalker(figure, 'samurai', 0.9 + (i % 5) * 0.045, i));
  }
  for (let i = 0; i < 20; i += 1) {
    const look = GEISHA_LOOKS[i % GEISHA_LOOKS.length];
    const figure = buildGeisha({
      pale, hair, black, gold, lip, eye, white,
      cloth: look.cloth,
      obi: look.obi,
      pattern: kimonoTexture(look.cloth),
    });
    figure.root.userData.moves = true;
    scene.add(figure.root);
    people.push(makeWalker(figure, 'geisha', 0.62 + (i % 5) * 0.03, i + 20));
  }

  return {
    update(dt, hours) {
      for (let i = 0; i < people.length; i += 1) {
        const person = people[i];
        if (person.mode !== 'walk') continue;
        const here = pointAlong(person.points, person.travel);
        const ahead = pointAlong(person.points, Math.min(person.length, person.travel + 0.8));
        const dx = ahead.x - here.x;
        const dz = ahead.z - here.z;
        const len = Math.hypot(dx, dz) || 1;
        person.fx = dx / len;
        person.fz = dz / len;
        const side = laneOffset(person, here.x, here.z);
        person.footX = here.x + person.fz * side;
        person.footZ = here.z - person.fx * side;
      }
      for (let i = 0; i < people.length; i += 1) {
        const person = people[i];
        person.pace = person.mode === 'walk' ? followPace(person) : 1;
        stepPerson(person, dt, terrain, hours);
      }
    },
  };
}

function makeWalker(figure, kind, speed, salt) {
  figure.root.traverse((obj) => {
    obj.userData.moves = true;
  });
  const from = salt % HOUSES.length;
  const to = pickFar(from, -1);
  const points = visitRoute(from, to);
  const length = pathLength(points);
  return {
    ...figure,
    from,
    to,
    points,
    length,
    travel: length * (0.08 + ((salt * 37) % 80) / 100),
    kind,
    speed,
    stride: kind === 'samurai' ? 0.434 : 0.238,
    mode: 'walk',
    dwell: 0,
    phase: salt * 1.7,
    lane: 0.8 + (salt % 4) * 0.06,
    yaw: undefined,
  };
}

function stepPerson(person, dt, terrain, hours) {
  if (person.mode === 'inside') {
    person.dwell -= dt;
    person.root.visible = false;
    const held = person.kind === 'geisha' && (hours >= 20 || hours < 8);
    if (held || person.dwell > 0) return;
    beginTrip(person, person.to);
    return;
  }

  person.travel += person.speed * person.pace * dt;
  if (person.travel >= person.length - 0.15) {
    const end = person.points[person.points.length - 1];
    placeWalker(person, end.x, end.z, end.x, end.z, terrain, dt);
    person.mode = 'inside';
    person.dwell = 4 + Math.random() * 8;
    person.root.visible = false;
    return;
  }

  const here = pointAlong(person.points, person.travel);
  const ahead = pointAlong(person.points, Math.min(person.length, person.travel + 0.7));
  placeWalker(person, here.x, here.z, ahead.x, ahead.z, terrain, dt);
  person.phase += dt * person.speed * person.pace * (3.1 / 0.7);
  const swing = Math.sin(person.phase);
  person.leftLeg.rotation.x = swing * person.stride;
  person.rightLeg.rotation.x = -swing * person.stride;
  person.leftArm.rotation.x = -swing * person.stride * 0.65;
  person.rightArm.rotation.x = swing * person.stride * 0.55;
  person.bob.position.y = Math.abs(Math.cos(person.phase)) * 0.025;
  person.root.visible = true;
}

function beginTrip(person, from) {
  const to = pickFar(from, person.from);
  const points = visitRoute(from, to);
  person.from = from;
  person.to = to;
  person.points = points;
  person.length = pathLength(points);
  person.travel = 0;
  person.mode = 'walk';
  person.root.visible = true;
}

function followPace(person) {
  let pace = 1;
  for (let i = 0; i < people.length; i += 1) {
    const other = people[i];
    if (other === person || other.mode !== 'walk') continue;
    const dx = other.footX - person.footX;
    const dz = other.footZ - person.footZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04 || dist > 2.05) continue;
    const forward = (dx * person.fx + dz * person.fz) / dist;
    if (forward < 0.5) continue;
    const same = other.fx * person.fx + other.fz * person.fz;
    if (same < 0.4) continue;
    const lateral = Math.abs(dx * person.fz - dz * person.fx);
    if (lateral > 0.72) continue;
    const gap = dist * forward;
    const slow = Math.max(0.05, Math.min(1, (gap - 0.62) / 0.95));
    if (slow < pace) pace = slow;
  }
  return pace;
}

function smoothRoute(points) {
  if (points.length < 3) return points;
  const cleaned = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const prev = cleaned[cleaned.length - 1];
    if (Math.hypot(points[i].x - prev.x, points[i].z - prev.z) > 0.4) cleaned.push(points[i]);
  }
  if (cleaned.length < 3) return cleaned;
  const out = [cleaned[0]];
  for (let i = 1; i < cleaned.length - 1; i += 1) {
    const a = out[out.length - 1];
    const b = cleaned[i];
    const c = cleaned[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const bcx = c.x - b.x;
    const bcz = c.z - b.z;
    const lab = Math.hypot(abx, abz);
    const lbc = Math.hypot(bcx, bcz);
    if (lab < 0.25 || lbc < 0.25) continue;
    const uax = abx / lab;
    const uaz = abz / lab;
    const ubx = bcx / lbc;
    const ubz = bcz / lbc;
    const dot = Math.max(-1, Math.min(1, uax * ubx + uaz * ubz));
    const phi = Math.acos(dot);
    if (phi < 0.28) {
      out.push(b);
      continue;
    }
    let radius = Math.min(2.8, lab * 0.42, lbc * 0.42);
    let setback = radius * Math.tan(phi / 2);
    const maxSet = Math.min(lab, lbc) * 0.42;
    if (setback > maxSet) {
      setback = maxSet;
      radius = setback / Math.tan(Math.max(phi / 2, 0.08));
    }
    const t1 = { x: b.x - uax * setback, z: b.z - uaz * setback };
    const t2 = { x: b.x + ubx * setback, z: b.z + ubz * setback };
    let nx = uaz;
    let nz = -uax;
    let cx = t1.x + nx * radius;
    let cz = t1.z + nz * radius;
    if (Math.abs(Math.hypot(t2.x - cx, t2.z - cz) - radius) > 0.4) {
      nx = -nx;
      nz = -nz;
      cx = t1.x + nx * radius;
      cz = t1.z + nz * radius;
    }
    out.push(t1);
    const a0 = Math.atan2(t1.x - cx, t1.z - cz);
    let sweep = Math.atan2(t2.x - cx, t2.z - cz) - a0;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    const steps = Math.max(2, Math.round(Math.abs(sweep) / 0.32));
    for (let s = 1; s < steps; s += 1) {
      const ang = a0 + sweep * (s / steps);
      out.push({ x: cx + Math.sin(ang) * radius, z: cz + Math.cos(ang) * radius });
    }
    out.push(t2);
  }
  out.push(cleaned[cleaned.length - 1]);
  return out;
}

function pickFar(here, avoid) {
  const origin = HOUSES[here];
  const pool = [];
  const near = [];
  for (let i = 0; i < HOUSES.length; i += 1) {
    if (i === here || i === avoid) continue;
    const d = Math.hypot(HOUSES[i].x - origin.x, HOUSES[i].z - origin.z);
    if (d >= 38) pool.push(i);
    else near.push(i);
  }
  const choices = pool.length ? pool : near;
  return choices[Math.floor(Math.random() * choices.length)];
}

function placeWalker(person, x, z, nx, nz, terrain, dt) {
  const dx = nx - x;
  const dz = nz - z;
  const len = Math.hypot(dx, dz);
  let px = x;
  let pz = z;
  if (len > 1e-3) {
    const fx = dx / len;
    const fz = dz / len;
    const side = laneOffset(person, x, z);
    px += fz * side;
    pz -= fx * side;
    const target = Math.atan2(fx, fz);
    if (person.yaw === undefined) person.yaw = target;
    else {
      let delta = target - person.yaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const limit = 2.4 * dt;
      if (delta > limit) delta = limit;
      else if (delta < -limit) delta = -limit;
      person.yaw += delta;
    }
    person.root.rotation.y = person.yaw;
  }
  const y = terrain.sampleHeight(px, pz);
  person.root.position.set(px, y + 0.06, pz);
}

function laneOffset(person, x, z) {
  const road = distToRoad(x, z);
  const onStreet = smoothstep(2.2, 0.7, road);
  const walk = 0.32 + (person.lane - 0.8) * 0.35;
  return person.lane * onStreet + walk * (1 - onStreet);
}

function distToRoad(x, z) {
  let best = Infinity;
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      const ax = path[i].x;
      const az = path[i].z;
      const bx = path[i + 1].x;
      const bz = path[i + 1].z;
      const rx = bx - ax;
      const rz = bz - az;
      const len2 = rx * rx + rz * rz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * rx + (z - az) * rz) / len2));
      const d = Math.hypot(ax + rx * t - x, az + rz * t - z);
      if (d < best) best = d;
    }
  }
  return best;
}

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function doorOf(house) {
  const dx = house.faceX - house.x;
  const dz = house.faceZ - house.z;
  const len = Math.hypot(dx, dz) || 1;
  const reach = house.d / 2 + 0.4;
  return { x: house.x + (dx / len) * reach, z: house.z + (dz / len) * reach };
}

function buildNetwork() {
  const nodes = [];
  function addNode(x, z, join) {
    for (let i = 0; i < nodes.length; i += 1) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) <= join) return i;
    }
    nodes.push({ x, z, links: [] });
    return nodes.length - 1;
  }
  function link(a, b) {
    if (a === b) return;
    if (nodes[a].links.some((edge) => edge.to === b)) return;
    const dist = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    nodes[a].links.push({ to: b, dist });
    nodes[b].links.push({ to: a, dist });
  }
  const raw = [];
  for (let p = 0; p < PATHS.length; p += 1) {
    const path = PATHS[p];
    for (let i = 0; i < path.length - 1; i += 1) {
      raw.push({
        ax: path[i].x, az: path[i].z, bx: path[i + 1].x, bz: path[i + 1].z,
      });
    }
  }
  const cuts = raw.map(() => [0, 1]);
  function addCut(index, t) {
    if (t <= 0.004 || t >= 0.996) return;
    cuts[index].push(t);
  }
  for (let i = 0; i < raw.length; i += 1) {
    for (let j = i + 1; j < raw.length; j += 1) {
      const hit = segmentCross(raw[i], raw[j]);
      if (!hit) continue;
      addCut(i, hit.t);
      addCut(j, hit.u);
    }
    for (let h = 0; h < HOUSES.length; h += 1) {
      const face = projectSegment(raw[i], HOUSES[h].faceX, HOUSES[h].faceZ);
      if (face.dist < 2.4) addCut(i, face.t);
    }
  }
  for (let i = 0; i < raw.length; i += 1) {
    const unique = cuts[i].sort((a, b) => a - b).filter((t, index, list) => (
      index === 0 || t - list[index - 1] > 0.004
    ));
    let prev = -1;
    for (let c = 0; c < unique.length; c += 1) {
      const t = unique[c];
      const id = addNode(
        raw[i].ax + (raw[i].bx - raw[i].ax) * t,
        raw[i].az + (raw[i].bz - raw[i].az) * t,
        1.6,
      );
      if (prev >= 0) link(prev, id);
      prev = id;
    }
  }
  const doorIds = HOUSES.map((house) => {
    const door = doorOf(house);
    const faceId = addNode(house.faceX, house.faceZ, 2.4);
    const doorId = addNode(door.x, door.z, 0.35);
    link(doorId, faceId);
    if (nodes[faceId].links.length < 2) {
      let near = -1;
      let nearD = Infinity;
      for (let i = 0; i < nodes.length; i += 1) {
        if (i === faceId || i === doorId) continue;
        const d = Math.hypot(nodes[i].x - house.faceX, nodes[i].z - house.faceZ);
        if (d < nearD) {
          nearD = d;
          near = i;
        }
      }
      if (near >= 0 && nearD < 8) link(faceId, near);
    }
    return doorId;
  });
  return { nodes, doorIds };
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
  if (t < 0.02 || t > 0.98 || u < 0.02 || u > 0.98) return null;
  return { t, u };
}

function projectSegment(seg, x, z) {
  const rx = seg.bx - seg.ax;
  const rz = seg.bz - seg.az;
  const len2 = rx * rx + rz * rz || 1;
  const t = Math.max(0, Math.min(1, ((x - seg.ax) * rx + (z - seg.az) * rz) / len2));
  const px = seg.ax + rx * t;
  const pz = seg.az + rz * t;
  return { t, dist: Math.hypot(px - x, pz - z) };
}

function shortest(nodes, start, goal) {
  const dist = new Array(nodes.length).fill(Infinity);
  const prev = new Array(nodes.length).fill(-1);
  const used = new Array(nodes.length).fill(false);
  dist[start] = 0;
  for (let n = 0; n < nodes.length; n += 1) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i += 1) {
      if (!used[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u < 0) break;
    if (u === goal) break;
    used[u] = true;
    const links = nodes[u].links;
    for (let k = 0; k < links.length; k += 1) {
      const edge = links[k];
      const next = dist[u] + edge.dist;
      if (next < dist[edge.to]) {
        dist[edge.to] = next;
        prev[edge.to] = u;
      }
    }
  }
  if (!Number.isFinite(dist[goal])) return [nodes[start]];
  const path = [];
  for (let i = goal; i >= 0; i = prev[i]) path.push({ x: nodes[i].x, z: nodes[i].z });
  path.reverse();
  return path;
}

function pathLength(points) {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
  }
  return Math.max(total, 0.5);
}

function pointAlong(points, distance) {
  let left = distance;
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz);
    if (left <= len || i === points.length - 2) {
      const t = len < 1e-4 ? 0 : Math.max(0, Math.min(1, left / len));
      return { x: points[i].x + dx * t, z: points[i].z + dz * t };
    }
    left -= len;
  }
  return points[points.length - 1];
}

function buildSamurai(mat) {
  const cloth = new THREE.MeshStandardMaterial({ color: mat.cloth, roughness: 0.82 });
  const hakamaMat = new THREE.MeshStandardMaterial({ color: mat.hakama, roughness: 0.84 });
  const root = new THREE.Group();
  const bob = new THREE.Group();
  root.add(bob);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.46, 8), cloth);
  torso.position.y = 1.22;
  torso.castShadow = true;
  bob.add(torso);

  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.22), cloth);
  shoulder.position.y = 1.4;
  shoulder.castShadow = true;
  bob.add(shoulder);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.04, 0.2),
    new THREE.MeshStandardMaterial({ color: '#e7e1d6', roughness: 0.7 }),
  );
  stripe.position.y = 1.46;
  bob.add(stripe);

  const hakama = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.52, 8), hakamaMat);
  hakama.position.y = 0.78;
  hakama.castShadow = true;
  bob.add(hakama);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), mat.skin);
  head.position.y = 1.6;
  head.scale.set(1, 1.08, 0.96);
  head.castShadow = true;
  bob.add(head);
  addEyes(bob, mat.eye, 1.62, 0.09);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.01), mat.hair);
  brow.position.set(0, 1.67, 0.09);
  bob.add(brow);

  const scalp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat.hair);
  scalp.position.y = 1.66;
  scalp.scale.set(1.02, 0.55, 1);
  bob.add(scalp);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat.hair);
  knot.position.set(0, 1.74, -0.02);
  knot.scale.set(1, 0.8, 1.3);
  bob.add(knot);

  const leftArm = limb(bob, -0.24, 1.38, mat.skin, cloth, true);
  const rightArm = limb(bob, 0.24, 1.38, mat.skin, cloth, true);
  const leftLeg = limb(bob, -0.09, 0.92, mat.skin, hakamaMat, false);
  const rightLeg = limb(bob, 0.09, 0.92, mat.skin, hakamaMat, false);
  addFoot(leftLeg, mat.straw, false, 0.86);
  addFoot(rightLeg, mat.straw, false, 0.86);
  addSwords(bob, mat.black, mat.gold);

  torso.layers.enable(1);
  return { root, bob, leftArm, rightArm, leftLeg, rightLeg };
}

function buildGeisha(mat) {
  const root = new THREE.Group();
  const bob = new THREE.Group();
  root.add(bob);
  addGeishaHead(bob, mat);

  const cloth = new THREE.MeshStandardMaterial({
    map: mat.pattern,
    color: '#ffffff',
    roughness: 0.72,
  });
  const obiMat = new THREE.MeshStandardMaterial({ color: mat.obi, roughness: 0.5 });
  addGeishaKimono(bob, cloth, obiMat, mat.white);

  const leftArm = geishaLimb(bob, -0.13, 1.30, mat.pale, cloth, true);
  const rightArm = geishaLimb(bob, 0.13, 1.30, mat.pale, cloth, true);
  const leftLeg = geishaLimb(bob, -0.062, 0.74, mat.pale, cloth, false);
  const rightLeg = geishaLimb(bob, 0.062, 0.74, mat.pale, cloth, false);
  addFoot(leftLeg, mat.black, true, 0.72);
  addFoot(rightLeg, mat.black, true, 0.72);
  leftArm.rotation.z = -0.08;
  rightArm.rotation.z = 0.28;
  addParasol(bob, mat.cloth, mat.black);

  return { root, bob, leftArm, rightArm, leftLeg, rightLeg };
}

function addGeishaHead(bob, mat) {
  const head = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.030, 1.39),
    new THREE.Vector2(0.050, 1.42),
    new THREE.Vector2(0.060, 1.47),
    new THREE.Vector2(0.066, 1.52),
    new THREE.Vector2(0.058, 1.57),
    new THREE.Vector2(0.036, 1.62),
  ], 16), mat.pale);
  head.scale.set(0.96, 1, 1.02);
  head.castShadow = true;
  bob.add(head);

  for (const side of [-0.026, 0.026]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), mat.white);
    sclera.scale.set(1.25, 0.72, 0.5);
    sclera.position.set(side, 1.515, 0.064);
    bob.add(sclera);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 5), mat.eye);
    iris.position.set(side, 1.514, 0.070);
    bob.add(iris);
  }
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.005, 0.006), mat.hair);
    brow.position.set(side * 0.028, 1.538, 0.062);
    brow.rotation.z = side * -0.22;
    bob.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), mat.pale);
  nose.scale.set(0.62, 1.05, 1.25);
  nose.position.set(0, 1.485, 0.070);
  bob.add(nose);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), mat.lip);
  mouth.scale.set(1.35, 0.45, 0.48);
  mouth.position.set(0, 1.452, 0.066);
  bob.add(mouth);

  const wig = new THREE.Mesh(new THREE.SphereGeometry(0.102, 12, 8), mat.hair);
  wig.position.set(0, 1.57, -0.008);
  wig.scale.set(1.05, 0.55, 1.08);
  bob.add(wig);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat.hair);
    wing.scale.set(0.7, 1.05, 0.75);
    wing.position.set(side * 0.072, 1.50, -0.03);
    bob.add(wing);
  }
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), mat.hair);
  bun.position.set(0, 1.64, -0.04);
  bob.add(bun);
  for (const side of [-1, 1]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.13, 5), side > 0 ? mat.gold : mat.lip);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(side * 0.082, 1.63, -0.01);
    bob.add(pin);
  }
}

function sculptFigure(geo, bustPush, seatPush, lobes) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const bust = Math.exp(-((y - 1.15) ** 2) / 0.016);
    if (z > 0.01) z += bust * bustPush;
    const cup = Math.exp(-((y - 1.15) ** 2) / 0.006) * Math.exp(-((Math.abs(x) - 0.05) ** 2) / 0.0012);
    if (z > 0) z += cup * lobes;
    const seat = Math.exp(-((y - 0.74) ** 2) / 0.02);
    if (z < -0.01) z -= seat * seatPush;
    const shoulder = Math.exp(-((y - 1.30) ** 2) / 0.0045);
    if (x !== 0) x += Math.sign(x) * shoulder * 0.032;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
}

function addGeishaKimono(bob, cloth, obiMat, white) {
  const geo = new THREE.LatheGeometry([
    new THREE.Vector2(0.22, 0.04),
    new THREE.Vector2(0.165, 0.32),
    new THREE.Vector2(0.140, 0.54),
    new THREE.Vector2(0.146, 0.70),
    new THREE.Vector2(0.152, 0.78),
    new THREE.Vector2(0.128, 0.88),
    new THREE.Vector2(0.086, 0.95),
    new THREE.Vector2(0.062, 1.01),
    new THREE.Vector2(0.084, 1.07),
    new THREE.Vector2(0.118, 1.12),
    new THREE.Vector2(0.140, 1.16),
    new THREE.Vector2(0.118, 1.22),
    new THREE.Vector2(0.108, 1.28),
    new THREE.Vector2(0.130, 1.33),
  ], 24);
  sculptFigure(geo, 0.012, 0.01, 0.026);
  const kimono = new THREE.Mesh(geo, cloth);
  kimono.scale.set(1.14, 1, 1.04);
  kimono.castShadow = true;
  bob.add(kimono);

  for (const side of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.016), white);
    flap.position.set(side * 0.032, 1.26, 0.072);
    flap.rotation.z = side * -0.42;
    flap.rotation.x = -0.22;
    bob.add(flap);
  }

  const obi = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.14), obiMat);
  obi.position.set(0, 0.98, 0.01);
  obi.castShadow = true;
  bob.add(obi);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.055), obiMat);
  bow.position.set(0, 1.01, -0.11);
  bob.add(bow);
}

function geishaLimb(parent, x, y, skin, sleeve, isArm) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  parent.add(pivot);
  if (isArm) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.24, 8), sleeve);
    upper.position.y = -0.12;
    upper.castShadow = true;
    pivot.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.017, 0.22, 8), skin);
    lower.position.set(0.0, -0.33, 0.015);
    const bend = 0.5;
    lower.rotation.x = bend;
    lower.castShadow = true;
    pivot.add(lower);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), skin);
    hand.scale.set(0.72, 1.1, 0.5);
    hand.position.set(0, -0.33 - Math.cos(bend) * 0.12, 0.015 + Math.sin(bend) * 0.12);
    pivot.add(hand);
    return pivot;
  }
  const thigh = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.086, 0),
    new THREE.Vector2(0.076, -0.1),
    new THREE.Vector2(0.052, -0.24),
    new THREE.Vector2(0.040, -0.36),
  ], 12), sleeve);
  thigh.castShadow = true;
  pivot.add(thigh);
  const calf = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.038, -0.34),
    new THREE.Vector2(0.050, -0.48),
    new THREE.Vector2(0.030, -0.62),
    new THREE.Vector2(0.022, -0.70),
  ], 12), sleeve);
  calf.castShadow = true;
  pivot.add(calf);
  return pivot;
}

function addParasol(parent, clothHex, shaftMat) {
  const paper = new THREE.MeshStandardMaterial({
    color: clothHex,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const hold = new THREE.Group();
  hold.position.set(0.28, 1.84, 0.1);
  hold.rotation.z = -0.28;
  hold.rotation.x = -0.12;
  parent.add(hold);

  const dome = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.015, 0.18),
    new THREE.Vector2(0.12, 0.15),
    new THREE.Vector2(0.28, 0.08),
    new THREE.Vector2(0.42, 0.02),
    new THREE.Vector2(0.48, 0),
    new THREE.Vector2(0.44, -0.012),
  ], 20), paper);
  dome.castShadow = true;
  hold.add(dome);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), shaftMat);
  finial.position.y = 0.19;
  hold.add(finial);

  for (let i = 0; i < 8; i += 1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.008), shaftMat);
    const ang = (i / 8) * Math.PI * 2;
    rib.position.set(Math.cos(ang) * 0.2, 0.05, Math.sin(ang) * 0.2);
    rib.rotation.y = -ang;
    rib.rotation.z = -0.22;
    hold.add(rib);
  }

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.62, 6), shaftMat);
  shaft.position.set(-0.02, -0.34, 0.01);
  shaft.rotation.z = 0.08;
  hold.add(shaft);
}

function limb(parent, x, y, skin, sleeve, isArm) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  parent.add(pivot);
  const upperLen = isArm ? 0.26 : 0.42;
  const lowerLen = isArm ? 0.24 : 0.4;
  const radius = isArm ? 0.045 : 0.055;
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.9, upperLen, 6), sleeve);
  upper.position.y = -upperLen * 0.5;
  upper.castShadow = true;
  pivot.add(upper);
  const lower = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.85, radius * 0.7, lowerLen, 6),
    isArm ? skin : sleeve,
  );
  lower.position.y = -upperLen - lowerLen * 0.45;
  lower.castShadow = true;
  pivot.add(lower);
  if (isArm) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), skin);
    hand.position.y = -upperLen - lowerLen;
    pivot.add(hand);
  }
  return pivot;
}

function addFoot(pivot, material, geta, drop) {
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.16), material);
  foot.position.set(0, -drop, 0.04);
  foot.castShadow = true;
  pivot.add(foot);
  if (!geta) return;
  for (const tooth of [-0.04, 0.04]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.025), material);
    block.position.set(0, -drop - 0.04, tooth);
    pivot.add(block);
  }
}

function addEyes(parent, material, y, z) {
  for (const side of [-0.032, 0.032]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), material);
    eye.position.set(side, y, z);
    parent.add(eye);
  }
}

function addSwords(parent, black, gold) {
  const saya = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.78, 6), black);
  saya.position.set(-0.2, 1.05, -0.04);
  saya.rotation.z = 0.55;
  saya.rotation.x = 0.15;
  saya.castShadow = true;
  parent.add(saya);
  const short = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.48, 6), black);
  short.position.set(-0.16, 1.02, 0.02);
  short.rotation.z = 0.5;
  parent.add(short);
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.015, 8), gold);
  guard.position.set(-0.16, 1.28, 0.02);
  guard.rotation.z = 0.55;
  parent.add(guard);
}

function kimonoTexture(hex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = hex;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,248,236,0.35)';
  g.lineWidth = 2;
  for (let i = -4; i < 8; i += 1) {
    g.beginPath();
    g.moveTo(i * 24, 0);
    g.lineTo(i * 24 + 64, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(i * 24 + 48, 0);
    g.lineTo(i * 24 - 16, 128);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
