import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export function createFireflies(scene, habitats) {
  const count = 240;
  const rand = mulberry32(99);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const home = [];

  for (let i = 0; i < count; i += 1) {
    const spot = habitats[Math.floor(rand() * habitats.length)] || { x: 0, y: 2, z: 0 };
    home.push({
      x: spot.x + (rand() - 0.5) * 14,
      y: spot.y + (rand() - 0.4) * 2.5,
      z: spot.z + (rand() - 0.5) * 14,
      ax: 1.2 + rand() * 2.4,
      az: 1.2 + rand() * 2.4,
      ay: 0.35 + rand() * 0.9,
      sx: 0.15 + rand() * 0.35,
      sy: 0.2 + rand() * 0.4,
      sz: 0.12 + rand() * 0.3,
      phase: rand() * Math.PI * 2,
    });
    phases[i] = home[i].phase;
    sizes[i] = 7 + rand() * 16;
    positions[i * 3 + 1] = home[i].y;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      varying float vGlow;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float blink = pow(max(sin(uTime * 1.7 + aPhase * 2.0), 0.0), 1.6);
        vGlow = 0.25 + 0.75 * blink;
        gl_PointSize = aSize * vGlow * clamp(190.0 / -mv.z, 0.4, 7.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vGlow;
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float d = length(p);
        float a = smoothstep(0.5, 0.02, d);
        if (a < 0.02) discard;
        vec3 col = mix(vec3(0.75, 0.95, 0.35), vec3(1.0, 0.96, 0.7), vGlow);
        gl_FragColor = vec4(col, a * uOpacity * vGlow);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  const attr = geometry.attributes.position;

  return {
    update(seconds, env) {
      material.uniforms.uTime.value = seconds;
      material.uniforms.uOpacity.value = env.fireflies;
      points.visible = env.fireflies > 0.03;
      for (let i = 0; i < home.length; i += 1) {
        const h = home[i];
        const x = h.x + Math.sin(seconds * h.sx + h.phase) * h.ax + Math.sin(seconds * 0.07 + h.phase) * 0.8;
        const y = h.y + Math.sin(seconds * h.sy + h.phase * 1.7) * h.ay;
        const z = h.z + Math.cos(seconds * h.sz + h.phase) * h.az;
        attr.setXYZ(i, x, Math.max(0.4, y), z);
      }
      attr.needsUpdate = true;
    },
  };
}
