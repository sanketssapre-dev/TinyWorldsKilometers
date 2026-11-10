import * as THREE from 'three';
import { FIELDS } from './layout.js';

export function createFields(scene, terrain) {
  const crops = [];
  const fences = [];
  for (let i = 0; i < FIELDS.length; i += 1) {
    const field = FIELDS[i];
    const y = terrain.sampleHeight(field.x, field.z);
    const rows = Math.floor(field.d / 1.7);
    for (let r = 0; r < rows; r += 1) {
      const lz = -field.d / 2 + 1.1 + r * 1.7;
      crops.push({
        x: field.x,
        y: y + 0.22,
        z: field.z,
        rot: field.rot,
        lx: 0,
        lz,
        length: field.w * 0.86,
        shade: 0.45 + (r % 3) * 0.12,
      });
    }
    if (i < 3) fences.push(field);
  }

  const cropMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.42, 0.55),
    new THREE.MeshStandardMaterial({ color: '#7da24a', roughness: 1, metalness: 0 }),
    crops.length,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < crops.length; i += 1) {
    const crop = crops[i];
    const c = Math.cos(crop.rot);
    const s = Math.sin(crop.rot);
    dummy.position.set(
      crop.x + crop.lx * c - crop.lz * s,
      crop.y,
      crop.z + crop.lx * s + crop.lz * c,
    );
    dummy.rotation.set(0, crop.rot, 0);
    dummy.scale.set(crop.length, 1, 1);
    dummy.updateMatrix();
    cropMesh.setMatrixAt(i, dummy.matrix);
    color.setRGB(0.42, 0.55 + crop.shade * 0.2, 0.22, THREE.SRGBColorSpace);
    cropMesh.setColorAt(i, color);
  }
  cropMesh.instanceMatrix.needsUpdate = true;
  cropMesh.instanceColor.needsUpdate = true;
  cropMesh.receiveShadow = true;
  cropMesh.castShadow = true;
  scene.add(cropMesh);

  buildFences(scene, terrain, fences);
}

function buildFences(scene, terrain, fields) {
  const posts = [];
  const rails = [];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    const y = terrain.sampleHeight(field.x, field.z);
    const hw = field.w / 2;
    const hd = field.d / 2;
    const corners = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];
    for (let e = 0; e < 4; e += 1) {
      const a = corners[e];
      const b = corners[(e + 1) % 4];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(2, Math.round(length / 2.4));
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const lx = a[0] + (b[0] - a[0]) * t;
        const lz = a[1] + (b[1] - a[1]) * t;
        posts.push(place(field, lx, lz, y));
      }
      for (let s = 0; s < steps; s += 1) {
        const t = (s + 0.5) / steps;
        const lx = a[0] + (b[0] - a[0]) * t;
        const lz = a[1] + (b[1] - a[1]) * t;
        const rot = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const span = length / steps;
        rails.push({ ...place(field, lx, lz, y + 0.55), rot: field.rot + rot, len: span * 0.92, y: y + 0.72 });
        rails.push({ ...place(field, lx, lz, y + 1.05), rot: field.rot + rot, len: span * 0.92, y: y + 1.15 });
      }
    }
  }

  const wood = new THREE.MeshStandardMaterial({ color: '#8a6244', roughness: 0.86 });
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.35, 0.14), wood, posts.length);
  const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 1), wood, rails.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < posts.length; i += 1) {
    dummy.position.set(posts[i].x, posts[i].y + 0.7, posts[i].z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postMesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < rails.length; i += 1) {
    const rail = rails[i];
    dummy.position.set(rail.x, rail.y, rail.z);
    dummy.rotation.set(0, rail.rot, 0);
    dummy.scale.set(1, 1, rail.len);
    dummy.updateMatrix();
    railMesh.setMatrixAt(i, dummy.matrix);
  }
  postMesh.instanceMatrix.needsUpdate = true;
  railMesh.instanceMatrix.needsUpdate = true;
  postMesh.castShadow = true;
  railMesh.castShadow = true;
  scene.add(postMesh, railMesh);
}

function place(field, lx, lz, y) {
  const c = Math.cos(field.rot);
  const s = Math.sin(field.rot);
  return {
    x: field.x + lx * c - lz * s,
    y,
    z: field.z + lx * s + lz * c,
  };
}
