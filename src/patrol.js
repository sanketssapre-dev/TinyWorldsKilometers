import * as THREE from 'three';
import { HOUSES } from './layout.js';
import { buildLoop } from './perimeter.js';

const CRUISE = 6;
const STRIDE = 3.4;
const FOLLOW = 12;

export function createPatrol(scene, terrain) {
  const route = patrolRoute();
  const length = pathLength(route);
  const horses = [];
  for (let i = 0; i < 3; i += 1) {
    const mount = buildMount(i);
    mount.root.traverse((obj) => {
      obj.userData.moves = true;
    });
    scene.add(mount.root);
    horses.push({
      ...mount,
      travel: (i * length) / 3,
      speed: CRUISE,
      phase: i * 1.7,
      yaw: undefined,
    });
  }

  return {
    update(dt) {
      const speeds = horses.map((horse) => paceFor(horse, horses, length));
      for (let i = 0; i < horses.length; i += 1) {
        const horse = horses[i];
        horse.speed = speeds[i];
        horse.travel = (horse.travel + horse.speed * dt) % length;
        const here = pointAlong(route, horse.travel, length);
        const ahead = pointAlong(route, horse.travel + 4, length);
        placeMount(horse, here, ahead, terrain, dt);
        horse.phase += (horse.speed * dt) / STRIDE * Math.PI * 2;
        canter(horse, horse.phase);
      }
    },
  };
}

function paceFor(horse, horses, length) {
  let speed = CRUISE;
  let gap = length;
  let lead = CRUISE;
  for (let i = 0; i < horses.length; i += 1) {
    const other = horses[i];
    if (other === horse) continue;
    let ahead = other.travel - horse.travel;
    if (ahead < 0) ahead += length;
    if (ahead < gap) {
      gap = ahead;
      lead = other.speed;
    }
  }
  if (gap < FOLLOW + 8) {
    const matched = lead + (gap - FOLLOW) * 0.42;
    speed = Math.min(speed, Math.max(1.5, matched));
  }
  return speed;
}

function patrolRoute() {
  const loop = buildLoop(HOUSES);
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < loop.length; i += 1) {
    sx += loop[i].x;
    sz += loop[i].z;
  }
  sx /= loop.length;
  sz /= loop.length;
  const ring = loop.map((p) => {
    let ox = p.x - sx;
    let oz = p.z - sz;
    const len = Math.hypot(ox, oz) || 1;
    ox /= len;
    oz /= len;
    return { x: p.x + ox * 2.6, z: p.z + oz * 2.6 };
  });
  ring.push(ring[0]);
  return ring;
}

function pathLength(points) {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
  }
  return Math.max(total, 1);
}

function pointAlong(points, distance, length) {
  let left = distance % length;
  if (left < 0) left += length;
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const span = Math.hypot(dx, dz);
    if (left <= span || i === points.length - 2) {
      const t = span < 1e-4 ? 0 : Math.max(0, Math.min(1, left / span));
      return { x: points[i].x + dx * t, z: points[i].z + dz * t };
    }
    left -= span;
  }
  return points[0];
}

function placeMount(horse, here, ahead, terrain, dt) {
  const dx = ahead.x - here.x;
  const dz = ahead.z - here.z;
  const len = Math.hypot(dx, dz) || 1;
  const target = Math.atan2(dx / len, dz / len);
  if (horse.yaw === undefined) horse.yaw = target;
  else {
    let delta = target - horse.yaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const limit = 1.15 * dt;
    if (delta > limit) delta = limit;
    else if (delta < -limit) delta = -limit;
    horse.yaw += delta;
  }
  horse.root.rotation.y = horse.yaw;
  horse.root.position.set(here.x, terrain.sampleHeight(here.x, here.z), here.z);
}

function canter(horse, phase) {
  const cycle = Math.PI * 2;
  const u = ((phase % cycle) + cycle) % cycle / cycle;
  let airborne = true;
  for (let i = 0; i < horse.legs.length; i += 1) {
    const leg = horse.legs[i];
    let t = u - leg.contact;
    if (t < 0) t += 1;
    const planted = t < leg.stance;
    if (planted) airborne = false;
    const s = planted ? t / leg.stance : (t - leg.stance) / (1 - leg.stance);
    const z = planted
      ? leg.z0 + (leg.z1 - leg.z0) * s
      : leg.z1 + (leg.z0 - leg.z1) * (s * s * (3 - 2 * s));
    const lift = planted ? 0 : Math.sin(s * Math.PI) * leg.tuck;
    solveLeg(leg, -leg.drop + lift, z, planted);
  }
  const rise = airborne ? Math.sin(((u - 0.54) / 0.46) * Math.PI) : 0;
  horse.body.position.y = Math.max(0, rise) * 0.06;
  horse.body.rotation.x = -0.015 + Math.max(0, rise) * 0.04;
  horse.body.rotation.z = Math.sin(u * Math.PI * 2) * 0.012;
  const nod = u > 0.18 && u < 0.52 ? 0.1 : -0.05;
  horse.neck.rotation.x = 0.95 + nod;
  horse.tail.rotation.x = 0.5 + Math.sin(u * Math.PI * 2) * 0.05;
  horse.tail.rotation.y = Math.sin(u * Math.PI * 2 + 0.6) * 0.16;
  horse.rider.seat.rotation.x = -0.04 - Math.max(0, rise) * 0.08;
  horse.rider.torso.rotation.x = -0.16 + Math.max(0, rise) * 0.05;
  horse.rider.head.rotation.x = -0.06 + (u > 0.18 && u < 0.52 ? 0.05 : -0.02);
}

function buildMount(index) {
  const coat = new THREE.MeshStandardMaterial({
    color: ['#161412', '#101114', '#1c1916'][index],
    roughness: 0.78,
  });
  const black = new THREE.MeshStandardMaterial({ color: '#0c0b0a', roughness: 0.7 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#2a241c', roughness: 0.6 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), coat);
  belly.scale.set(0.58, 0.62, 1.28);
  belly.position.set(0, 1.1, -0.02);
  belly.castShadow = true;
  body.add(belly);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), coat);
  chest.scale.set(0.85, 0.9, 1.05);
  chest.position.set(0, 1.12, 0.52);
  chest.castShadow = true;
  body.add(chest);
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), coat);
  rump.scale.set(0.9, 0.74, 1.12);
  rump.position.set(0, 1.16, -0.6);
  rump.castShadow = true;
  body.add(rump);
  const croup = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), coat);
  croup.scale.set(0.95, 0.5, 1.25);
  croup.position.set(0, 1.3, -0.48);
  croup.castShadow = true;
  body.add(croup);
  for (const side of [-1, 1]) {
    const ham = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), coat);
    ham.scale.set(0.9, 1.4, 0.85);
    ham.position.set(side * 0.08, 0.94, -0.46);
    ham.castShadow = true;
    body.add(ham);
  }

  const neck = new THREE.Group();
  neck.position.set(0, 1.26, 0.5);
  neck.rotation.x = 0.95;
  body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.56, 8), coat);
  neckMesh.position.y = 0.24;
  neckMesh.castShadow = true;
  neck.add(neckMesh);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.1), black);
  crest.position.set(0, 0.28, -0.08);
  neck.add(crest);

  const head = new THREE.Group();
  head.position.set(0, 0.5, 0.02);
  head.rotation.x = -0.84;
  neck.add(head);
  const profile = new THREE.Shape();
  profile.moveTo(-0.02, 0.05);
  profile.quadraticCurveTo(0.02, 0.12, 0.1, 0.09);
  profile.quadraticCurveTo(0.2, 0.085, 0.27, 0.05);
  profile.quadraticCurveTo(0.33, 0.02, 0.32, -0.025);
  profile.quadraticCurveTo(0.3, -0.055, 0.22, -0.04);
  profile.quadraticCurveTo(0.12, -0.07, 0.03, -0.025);
  profile.quadraticCurveTo(-0.02, 0.0, -0.02, 0.05);
  const headGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 12,
  });
  headGeo.translate(0, 0, -0.06);
  const skull = new THREE.Mesh(headGeo, coat);
  skull.rotation.y = -Math.PI / 2;
  skull.castShadow = true;
  head.add(skull);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), coat);
  cheek.scale.set(0.75, 0.9, 1.05);
  cheek.position.set(0, 0.01, 0.08);
  cheek.castShadow = true;
  head.add(cheek);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), coat);
  nose.scale.set(0.9, 0.72, 1.15);
  nose.position.set(0, -0.012, 0.28);
  nose.castShadow = true;
  head.add(nose);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.15, 5), black);
    ear.position.set(side * 0.035, 0.14, 0.04);
    ear.rotation.z = side * -0.18;
    ear.rotation.x = -0.15;
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), black);
    eye.position.set(side * 0.062, 0.04, 0.12);
    head.add(eye);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 4), black);
    nostril.scale.set(0.75, 0.9, 1.1);
    nostril.position.set(side * 0.032, -0.012, 0.32);
    head.add(nostril);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 1.32, -0.84);
  tail.rotation.x = 0.5;
  body.add(tail);
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.16, 6), coat);
  dock.position.y = -0.06;
  dock.castShadow = true;
  tail.add(dock);
  const locks = [
    { x: 0, len: 0.86, z: 0 },
    { x: -0.03, len: 0.74, z: 0.02 },
    { x: 0.03, len: 0.78, z: 0.02 },
    { x: -0.015, len: 0.68, z: -0.02 },
    { x: 0.015, len: 0.7, z: -0.02 },
  ];
  for (let i = 0; i < locks.length; i += 1) {
    const lock = locks[i];
    const hair = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.07, lock.len, 5), black);
    hair.position.set(lock.x, -0.12 - lock.len * 0.5, lock.z);
    hair.scale.set(1.15, 1, 0.7);
    hair.castShadow = true;
    tail.add(hair);
  }

  const legs = [
    horseLeg(body, -0.11, 1.02, 0.36, coat, hoofMat, true, 0.3, 0.26, 0.5, -0.38, 0.34),
    horseLeg(body, 0.11, 1.02, 0.36, coat, hoofMat, true, 0.14, 0.28, 0.42, -0.46, 0.3),
    horseLeg(body, -0.12, 1.1, -0.36, coat, hoofMat, false, 0.12, 0.3, 0.3, -0.58, 0.42),
    horseLeg(body, 0.12, 1.1, -0.36, coat, hoofMat, false, 0.0, 0.32, 0.24, -0.64, 0.4),
  ];

  const rider = buildRider(index);
  rider.seat.position.set(0, 1.34, -0.04);
  body.add(rider.seat);

  return { root, body, neck, tail, legs, rider };
}

function horseLeg(parent, x, y, z, coat, hoofMat, fore, contact, stance, z0, z1, tuck) {
  const hip = new THREE.Group();
  hip.position.set(x, y, z);
  parent.add(hip);
  const upperLen = fore ? 0.52 : 0.58;
  const lowerLen = fore ? 0.6 : 0.68;
  const upper = new THREE.Mesh(
    new THREE.CylinderGeometry(fore ? 0.095 : 0.12, fore ? 0.055 : 0.062, upperLen, 7),
    coat,
  );
  upper.position.y = -upperLen * 0.5;
  upper.castShadow = true;
  hip.add(upper);
  const knee = new THREE.Group();
  knee.position.y = -upperLen;
  hip.add(knee);
  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, lowerLen, 6), coat);
  cannon.position.y = -lowerLen * 0.5;
  cannon.castShadow = true;
  knee.add(cannon);
  const fetlock = new THREE.Group();
  fetlock.position.y = -lowerLen;
  knee.add(fetlock);
  const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.11), hoofMat);
  hoof.position.set(0, -0.015, 0.02);
  hoof.name = 'hoof';
  hoof.castShadow = true;
  fetlock.add(hoof);
  return {
    hip,
    knee,
    fetlock,
    upper: upperLen,
    lower: lowerLen,
    fore,
    drop: y - 0.045,
    contact,
    stance,
    z0,
    z1,
    tuck,
  };
}

function solveLeg(leg, targetY, targetZ, planted) {
  const dist = Math.hypot(targetY, targetZ) || 0.001;
  const max = leg.upper + leg.lower - 0.015;
  const min = Math.abs(leg.upper - leg.lower) + 0.015;
  const d = Math.max(min, Math.min(max, dist));
  const ty = targetY * (d / dist);
  const tz = targetZ * (d / dist);
  const targetAng = Math.atan2(tz, -ty);
  const cosHip = (leg.upper * leg.upper + d * d - leg.lower * leg.lower) / (2 * leg.upper * d);
  const hipOff = Math.acos(Math.max(-1, Math.min(1, cosHip)));
  const cosKnee = (leg.upper * leg.upper + leg.lower * leg.lower - d * d) / (2 * leg.upper * leg.lower);
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosKnee)));
  if (leg.fore) {
    leg.hip.rotation.x = -(targetAng + hipOff);
    leg.knee.rotation.x = bend;
  } else {
    leg.hip.rotation.x = -(targetAng - hipOff);
    leg.knee.rotation.x = -bend;
  }
  const flat = planted ? 0.12 : 0.45;
  leg.fetlock.rotation.x = flat - leg.hip.rotation.x - leg.knee.rotation.x;
}

function buildRider(index) {
  const looks = [
    { cloth: '#2a3f62', hakama: '#1a2433' },
    { cloth: '#3a3428', hakama: '#241e18' },
    { cloth: '#24362c', hakama: '#1c2420' },
  ];
  const look = looks[index];
  const cloth = new THREE.MeshStandardMaterial({ color: look.cloth, roughness: 0.82 });
  const hakama = new THREE.MeshStandardMaterial({ color: look.hakama, roughness: 0.84 });
  const skin = new THREE.MeshStandardMaterial({ color: '#c69674', roughness: 0.62 });
  const hair = new THREE.MeshStandardMaterial({ color: '#161311', roughness: 0.45 });
  const black = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.4 });
  const straw = new THREE.MeshStandardMaterial({ color: '#b08958', roughness: 0.9 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#e7e1d6', roughness: 0.7 });
  const seat = new THREE.Group();

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.42), black);
  saddle.position.set(0, 0.02, -0.02);
  saddle.castShadow = true;
  seat.add(saddle);

  const torso = new THREE.Group();
  torso.position.y = 0.1;
  torso.rotation.x = -0.16;
  seat.add(torso);

  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), hakama);
  hips.scale.set(1.35, 0.62, 1.05);
  hips.position.y = 0.04;
  hips.castShadow = true;
  torso.add(hips);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.34, 8), cloth);
  chest.position.y = 0.24;
  chest.castShadow = true;
  torso.add(chest);
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.16), cloth);
  shoulder.position.y = 0.4;
  torso.add(shoulder);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.028, 0.15), stripeMat);
  stripe.position.y = 0.44;
  torso.add(stripe);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.08, 6), skin);
  neck.position.y = 0.5;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.58;
  head.rotation.x = -0.06;
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), skin);
  skull.scale.set(0.96, 1.05, 0.94);
  skull.castShadow = true;
  head.add(skull);
  for (const side of [-0.028, 0.028]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 5), black);
    eye.position.set(side, 0.012, 0.078);
    head.add(eye);
  }
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 0.01), hair);
  brow.position.set(0, 0.05, 0.08);
  head.add(brow);
  const scalp = new THREE.Mesh(new THREE.SphereGeometry(0.086, 8, 6), hair);
  scalp.position.y = 0.04;
  scalp.scale.set(1.02, 0.48, 1);
  head.add(scalp);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), hair);
  knot.position.set(0, 0.09, -0.012);
  knot.scale.set(1, 0.75, 1.25);
  head.add(knot);

  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.16, 0.38, 0.02);
    torso.add(arm);
    const elbow = new THREE.Vector3(side * 0.02, -0.16, 0.14);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, elbow.length(), 6), cloth);
    upper.position.copy(elbow).multiplyScalar(0.5);
    upper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), elbow.clone().normalize());
    upper.castShadow = true;
    arm.add(upper);
    const forearmPivot = new THREE.Group();
    forearmPivot.position.copy(elbow);
    arm.add(forearmPivot);
    const handAt = new THREE.Vector3(side * -0.04, -0.02, 0.16);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, handAt.length(), 6), cloth);
    forearm.position.copy(handAt).multiplyScalar(0.5);
    forearm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), handAt.clone().normalize());
    forearm.castShadow = true;
    forearmPivot.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.026, 5, 4), skin);
    hand.position.copy(handAt);
    forearmPivot.add(hand);

    const thigh = new THREE.Group();
    thigh.position.set(side * 0.12, 0.02, 0.02);
    seat.add(thigh);
    const kneeAt = new THREE.Vector3(side * 0.1, -0.26, 0.07);
    const thighMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, kneeAt.length(), 6), hakama);
    thighMesh.position.copy(kneeAt).multiplyScalar(0.5);
    thighMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), kneeAt.clone().normalize());
    thighMesh.castShadow = true;
    thigh.add(thighMesh);
    const knee = new THREE.Group();
    knee.position.copy(kneeAt);
    thigh.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.03, 0.3, 6), hakama);
    shin.position.y = -0.15;
    shin.castShadow = true;
    knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.11), straw);
    foot.position.set(0, -0.32, 0.03);
    foot.name = 'rider-foot';
    foot.castShadow = true;
    knee.add(foot);
  }

  const saya = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.011, 0.58, 5), black);
  saya.position.set(-0.2, 0.06, -0.08);
  saya.rotation.z = 0.25;
  saya.rotation.x = 1.05;
  torso.add(saya);

  return { seat, torso, head };
}
