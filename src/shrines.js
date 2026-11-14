import * as THREE from 'three';

const torches = [];
let torchGlow = null;
let flameMat = null;

const FLAME_VERT = /* glsl */ `
varying vec2 vUv;
varying float vPhase;
void main() {
  vUv = uv;
  vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vPhase = origin.x * 0.21 + origin.z * 0.17;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const FLAME_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vPhase;
uniform float uTime;
uniform float uGlow;
void main() {
  float sway = sin(uTime * 11.0 + vPhase) * 0.07 + sin(uTime * 19.0 + vPhase * 2.0) * 0.035;
  vec2 uv = vec2(vUv.x + sway * vUv.y, vUv.y);
  float tear = sin(uv.y * 17.0 - uTime * 13.0 + vPhase) * 0.045 + sin(uv.y * 29.0 + uTime * 8.0) * 0.025;
  float width = 0.11 + uv.y * 0.46 + tear;
  float body = smoothstep(width, width * 0.22, abs(uv.x - 0.5));
  float rise = smoothstep(1.0, 0.05, uv.y);
  float lick = 0.72 + 0.28 * sin(uTime * 14.0 + vPhase + uv.y * 9.0);
  float tongue = body * rise * lick;
  float core = smoothstep(0.12, 0.0, abs(uv.x - 0.5)) * smoothstep(0.42, 0.0, uv.y);
  vec3 col = mix(vec3(0.55, 0.05, 0.0), vec3(1.0, 0.38, 0.02), smoothstep(0.9, 0.15, uv.y));
  col = mix(col, vec3(1.0, 0.95, 0.7), core);
  float alpha = tongue * uGlow;
  if (alpha < 0.03) discard;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

export function createTorii(red, black, span, height) {
  const gate = new THREE.Group();
  const lean = 0.04;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(height * 0.046, height * 0.06, height, 8),
      red,
    );
    pillar.position.set(side * span, height * 0.5, 0);
    pillar.rotation.z = side > 0 ? -lean : lean;
    pillar.castShadow = true;
    gate.add(pillar);
  }
  const nuki = new THREE.Mesh(
    new THREE.BoxGeometry(span * 2 + height * 0.14, height * 0.055, height * 0.075),
    black,
  );
  nuki.position.set(0, height * 0.66, 0);
  nuki.castShadow = true;
  gate.add(nuki);
  const kasagiW = span * 2 + height * 0.32;
  const kasagi = new THREE.Mesh(
    new THREE.BoxGeometry(kasagiW * 0.58, height * 0.072, height * 0.095),
    red,
  );
  kasagi.position.set(0, height * 0.95, 0);
  kasagi.castShadow = true;
  gate.add(kasagi);
  for (const side of [-1, 1]) {
    const end = new THREE.Mesh(
      new THREE.BoxGeometry(kasagiW * 0.26, height * 0.072, height * 0.095),
      red,
    );
    end.position.set(side * kasagiW * 0.39, height * 0.99, 0);
    end.rotation.z = side * 0.16;
    end.castShadow = true;
    gate.add(end);
  }
  const shim = new THREE.Mesh(
    new THREE.BoxGeometry(span * 2 + height * 0.1, height * 0.022, height * 0.05),
    black,
  );
  shim.position.set(0, height * 0.89, 0);
  gate.add(shim);
  return gate;
}

export const SHRINE_SITES = [
  { x: -8, z: 13, faceX: 8.9, faceZ: 12.3, scale: 1.05 },
  { x: 7, z: -29, faceX: 14.2, faceZ: -2.3, scale: 0.96 },
  { x: 52, z: -20, faceX: 29.9, faceZ: 0.8, scale: 1.08 },
  { x: -17, z: 46, faceX: 5.8, faceZ: 23.9, scale: 0.92 },
  { x: -41, z: 13, faceX: -2.6, faceZ: 12.3, scale: 1 },
  { x: 37, z: 73, faceX: 24.6, faceZ: 33.3, scale: 0.94 },
];

export function createShrines(scene, terrain, textures) {
  const wood = new THREE.MeshStandardMaterial({ map: textures.wood, color: '#a98462', roughness: 0.84 });
  const dark = new THREE.MeshStandardMaterial({ map: textures.roof, color: '#3e4852', roughness: 0.72 });
  const wall = new THREE.MeshStandardMaterial({ map: textures.wall, color: '#f4efe4', roughness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ map: textures.stone, color: '#9a958e', roughness: 1 });
  const vermillion = new THREE.MeshStandardMaterial({ color: '#d24a3c', roughness: 0.58 });
  const black = new THREE.MeshStandardMaterial({ color: '#1c1a18', roughness: 0.5 });
  const rope = new THREE.MeshStandardMaterial({ color: '#d9c7a2', roughness: 0.8 });
  const paper = new THREE.MeshStandardMaterial({ color: '#f7f4ee', roughness: 0.7, side: THREE.DoubleSide });
  const mats = { wood, dark, wall, stone, vermillion, black, rope, paper };

  torchGlow = new THREE.MeshBasicMaterial({
    map: textures.glow,
    color: '#ff7a28',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  flameMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0 },
    },
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < SHRINE_SITES.length; i += 1) buildHokora(scene, terrain, { ...SHRINE_SITES[i], ...mats, index: i });

  return {
    update(env) {
      const glow = env.lamps;
      if (flameMat) {
        flameMat.uniforms.uTime.value = env.seconds;
        flameMat.uniforms.uGlow.value = glow;
      }
      for (let i = 0; i < torches.length; i += 1) {
        const torch = torches[i];
        const wobble = Math.sin(env.seconds * 10.5 + torch.phase);
        const fast = Math.sin(env.seconds * 17.3 + torch.phase * 1.6);
        torch.fire.scale.set(1 + fast * 0.07, 0.78 + wobble * 0.24, 1);
        torch.fire.rotation.z = wobble * 0.14;
        torch.sprite.material.opacity = Math.max(0, glow * (0.9 + 0.1 * wobble));
        torch.sprite.visible = glow > 0.04;
      }
      if (torchGlow) torchGlow.opacity = Math.min(1, glow * 1.28);
    },
  };
}

function buildHokora(scene, terrain, spec) {
  const y = terrain.sampleHeight(spec.x, spec.z);
  const group = new THREE.Group();
  group.position.set(spec.x, y, spec.z);
  group.rotation.y = Math.atan2(spec.faceX - spec.x, spec.faceZ - spec.z);
  group.scale.setScalar(spec.scale);
  group.name = 'shrine';

  const gravel = new THREE.Mesh(new THREE.CircleGeometry(6.4, 22), spec.stone);
  gravel.rotation.x = -Math.PI / 2;
  gravel.position.y = 0.05;
  gravel.receiveShadow = true;
  group.add(gravel);

  for (let i = 0; i < 3; i += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.4 - i * 0.35, 0.16, 0.55), spec.stone);
    step.position.set(0, 0.1 + i * 0.16, 2.15 - i * 0.48);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  const platform = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.32, 3.35), spec.stone);
  platform.position.set(0, 0.62, -0.15);
  platform.castShadow = true;
  platform.receiveShadow = true;
  group.add(platform);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.1, 3.0), spec.wood);
  skirt.position.set(0, 0.82, -0.15);
  group.add(skirt);

  const posts = [
    [-1.42, -1.05],
    [1.42, -1.05],
    [-1.42, 0.95],
    [1.42, 0.95],
  ];
  for (let i = 0; i < posts.length; i += 1) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.25, 8), spec.vermillion);
    pillar.position.set(posts[i][0], 1.95, posts[i][1]);
    pillar.castShadow = true;
    group.add(pillar);
  }

  addLattice(group, 0, -1.12, 0, 2.5, 1.7, spec.wood, spec.black);
  addLattice(group, -1.48, -0.05, Math.PI / 2, 1.7, 1.7, spec.wood, spec.black);
  addLattice(group, 1.48, -0.05, Math.PI / 2, 1.7, 1.7, spec.wood, spec.black);

  const altar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 0.42), spec.wood);
  altar.position.set(0, 1.35, -0.72);
  altar.castShadow = true;
  group.add(altar);
  const offering = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.22), spec.black);
  offering.position.set(0, 1.82, -0.62);
  group.add(offering);

  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.12, 0.14), spec.wood);
  beam.position.set(0, 3.12, 0.95);
  group.add(beam);

  const roof = new THREE.Mesh(shrineRoof(4.7, 3.7, 0.95), spec.dark);
  roof.position.set(0, 3.05, -0.12);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  for (let i = -1; i <= 1; i += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 6), spec.black);
    log.rotation.z = Math.PI / 2;
    log.position.set(i * 0.55, 4.08, -0.12);
    group.add(log);
  }
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      const chigi = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), spec.dark);
      chigi.position.set(side * 0.16, 4.15, end * 1.35);
      chigi.rotation.z = side * 0.42;
      chigi.rotation.x = end * -0.15;
      group.add(chigi);
    }
  }

  const torii = createTorii(spec.vermillion, spec.black, 1.45, 4.7);
  torii.position.set(0, 0, 4.15);
  group.add(torii);
  const shime = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 6), spec.rope);
  shime.rotation.z = Math.PI / 2;
  shime.position.set(0, 3.15, 4.2);
  group.add(shime);
  for (let i = -3; i <= 3; i += 1) {
    const shide = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.36), spec.paper);
    shide.position.set(i * 0.32, 2.88, 4.26);
    shide.rotation.z = i * 0.12;
    group.add(shide);
  }

  for (const side of [-1, 1]) addTorch(group, side * 3.15, 0.35, spec.index * 2 + (side > 0 ? 1 : 0));

  for (const side of [-1, 1]) {
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.85, 6), spec.stone);
    lantern.position.set(side * 2.7, 0.48, 2.35);
    lantern.castShadow = true;
    group.add(lantern);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.42), spec.stone);
    cap.position.set(side * 2.7, 0.96, 2.35);
    group.add(cap);
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), spec.wall);
    light.position.set(side * 2.7, 0.78, 2.35);
    group.add(light);
  }

  scene.add(group);
}

function addTorch(group, x, z, salt) {
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.07, 1.55, 6),
    new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.86 }),
  );
  post.position.set(x, 0.82, z);
  post.castShadow = true;
  group.add(post);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 6), new THREE.MeshStandardMaterial({
    color: '#2a241c',
    roughness: 0.55,
  }));
  cup.position.set(x, 1.64, z);
  group.add(cup);

  const fire = new THREE.Group();
  fire.position.set(x, 1.72, z);
  fire.userData.moves = true;
  const blade = new THREE.PlaneGeometry(0.52, 1.15);
  const front = new THREE.Mesh(blade, flameMat);
  front.position.y = 0.58;
  front.renderOrder = 6;
  const side = new THREE.Mesh(blade, flameMat);
  side.position.y = 0.58;
  side.rotation.y = Math.PI / 2;
  side.renderOrder = 6;
  fire.add(front, side);
  group.add(fire);

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: torchGlow.map,
    color: '#ff7a22',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0,
    fog: false,
  }));
  sprite.position.set(x, 2.15, z);
  sprite.scale.set(8.64, 8.64, 1);
  group.add(sprite);

  const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 7.3), torchGlow);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, 0.1, z);
  pool.renderOrder = 3;
  group.add(pool);

  torches.push({ fire, sprite, phase: salt * 1.7 });
}

function addLattice(group, x, z, rotY, width, height, wood, dark) {
  const panel = new THREE.Group();
  panel.position.set(x, 0.86 + height * 0.5, z);
  panel.rotation.y = rotY;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.07), wood);
  top.position.y = height * 0.5;
  const bottom = top.clone();
  bottom.position.y = -height * 0.5;
  panel.add(top, bottom);
  const bars = 5;
  for (let i = 0; i < bars; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.045, 0.04), dark);
    slat.position.y = -height * 0.38 + (i / (bars - 1)) * height * 0.76;
    panel.add(slat);
  }
  for (let i = 0; i < 4; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, height * 0.86, 0.04), dark);
    slat.position.x = -width * 0.36 + i * width * 0.24;
    panel.add(slat);
  }
  group.add(panel);
}

function shrineRoof(width, depth, rise) {
  const segX = 12;
  const segZ = 10;
  const positions = [];
  const indices = [];
  for (let iz = 0; iz <= segZ; iz += 1) {
    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX;
      const v = iz / segZ;
      const edge = Math.max(Math.abs(u - 0.5) * 2, Math.abs(v - 0.5) * 2);
      const y = rise * (1 - edge ** 0.85) + edge ** 2.2 * 0.34;
      positions.push((u - 0.5) * width, y, (v - 0.5) * depth);
    }
  }
  for (let iz = 0; iz < segZ; iz += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      indices.push(a, c, b, b, c, c + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
