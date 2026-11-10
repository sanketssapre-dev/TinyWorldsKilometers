import * as THREE from 'three';

function canvasTexture(size, draw, wrap = false) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  draw(g, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (wrap) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  return texture;
}

export function createTextures() {
  const wall = canvasTexture(256, (g, s) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, s, s);
    const img = g.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 18;
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n - 1));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n - 4));
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(150, 126, 96, 0.16)';
    g.lineWidth = 3;
    for (let y = 40; y < s; y += 78) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y + 2);
      g.stroke();
    }
  });

  const roof = canvasTexture(256, (g, s) => {
    g.fillStyle = '#c5ccd1';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 14) {
      g.fillStyle = y % 28 === 0 ? '#8e979e' : '#aeb6bc';
      g.fillRect(0, y, s, 2);
      g.strokeStyle = 'rgba(70, 78, 84, 0.35)';
      g.lineWidth = 1;
      for (let x = (y / 14) % 2 === 0 ? 0 : 9; x < s; x += 18) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, y + 14);
        g.stroke();
      }
    }
  }, true);

  const wood = canvasTexture(256, (g, s) => {
    g.fillStyle = '#d7c3aa';
    g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 28) {
      g.fillStyle = x % 56 === 0 ? 'rgba(90, 58, 36, 0.18)' : 'rgba(120, 86, 52, 0.08)';
      g.fillRect(x, 0, 2, s);
    }
    const img = g.getImageData(0, 0, s, s);
    for (let y = 0; y < s; y += 1) {
      for (let x = 0; x < s; x += 1) {
        const i = (y * s + x) * 4;
        const n = (Math.random() - 0.5) * 16;
        img.data[i] += n;
        img.data[i + 1] += n * 0.8;
        img.data[i + 2] += n * 0.5;
      }
    }
    g.putImageData(img, 0, 0);
  }, true);

  const stone = canvasTexture(128, (g, s) => {
    g.fillStyle = '#d5d0c8';
    g.fillRect(0, 0, s, s);
    const img = g.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 28;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n - 2;
    }
    g.putImageData(img, 0, 0);
  });

  const lattice = canvasTexture(128, (g, s) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#140e0a';
    g.lineWidth = 14;
    g.strokeRect(6, 6, s - 12, s - 12);
    g.lineWidth = 8;
    const cuts = [0.34, 0.66];
    for (const t of cuts) {
      const p = 8 + t * (s - 16);
      g.beginPath();
      g.moveTo(p, 8);
      g.lineTo(p, s - 8);
      g.stroke();
      g.beginPath();
      g.moveTo(8, p);
      g.lineTo(s - 8, p);
      g.stroke();
    }
  });

  const moon = canvasTexture(512, (g, s) => {
    const grd = g.createRadialGradient(s * 0.42, s * 0.4, s * 0.1, s * 0.5, s * 0.5, s * 0.55);
    grd.addColorStop(0, '#f4f0e4');
    grd.addColorStop(0.55, '#e4dcc8');
    grd.addColorStop(1, '#c9c0aa');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(120, 118, 112, 0.28)';
    g.beginPath();
    g.ellipse(s * 0.38, s * 0.46, s * 0.16, s * 0.1, 0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(s * 0.62, s * 0.58, s * 0.12, s * 0.08, -0.3, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 70; i += 1) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 2 + Math.random() * 14;
      const shade = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      shade.addColorStop(0, 'rgba(70, 68, 62, 0.35)');
      shade.addColorStop(0.55, 'rgba(90, 86, 78, 0.18)');
      shade.addColorStop(1, 'rgba(90, 86, 78, 0)');
      g.fillStyle = shade;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });

  const glow = canvasTexture(128, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.18, 'rgba(255,255,255,0.45)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });

  const blossom = canvasTexture(512, (g, s) => {
    g.fillStyle = '#f4c5d0';
    g.fillRect(0, 0, s, s);
    const patches = [
      ['#d97890', 0.22],
      ['#c45d78', 0.16],
      ['#f7dde4', 0.2],
      ['#e89aaf', 0.18],
      ['#b84d6a', 0.12],
    ];
    for (let i = 0; i < 36; i += 1) {
      const tone = patches[i % patches.length];
      g.fillStyle = hexAlpha(tone[0], 0.35 + Math.random() * 0.4);
      g.beginPath();
      g.ellipse(
        Math.random() * s,
        Math.random() * s,
        28 + Math.random() * 70,
        22 + Math.random() * 48,
        Math.random() * Math.PI,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    for (let i = 0; i < 90; i += 1) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 7 + Math.random() * 11;
      const pale = Math.random() > 0.55;
      g.fillStyle = pale ? '#fff7f8' : '#f3b4c3';
      for (let p = 0; p < 5; p += 1) {
        const a = (p / 5) * Math.PI * 2;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.48, r * 0.28, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f0d48a';
      g.beginPath();
      g.arc(x, y, r * 0.16, 0, Math.PI * 2);
      g.fill();
    }
  }, true);

  const foliage = canvasTexture(512, (g, s) => {
    g.fillStyle = '#6d9448';
    g.fillRect(0, 0, s, s);
    const tones = ['#4e7634', '#7fa654', '#3f682c', '#8eaf62', '#5d8740', '#2f5524'];
    for (let i = 0; i < 70; i += 1) {
      g.fillStyle = hexAlpha(tones[i % tones.length], 0.45 + Math.random() * 0.45);
      g.beginPath();
      g.ellipse(
        Math.random() * s,
        Math.random() * s,
        18 + Math.random() * 46,
        10 + Math.random() * 22,
        Math.random() * Math.PI,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.strokeStyle = 'rgba(40, 62, 28, 0.25)';
    g.lineWidth = 2;
    for (let i = 0; i < 40; i += 1) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 20, y - 16, x + 34, y + 4);
      g.stroke();
    }
  }, true);

  const bark = canvasTexture(256, (g, s) => {
    g.fillStyle = '#6a4a34';
    g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 1) {
      const ridge = Math.sin(x * 0.35) * 8 + (Math.random() - 0.5) * 10;
      g.strokeStyle = `rgba(${70 + ridge}, ${48 + ridge * 0.4}, ${30}, 0.45)`;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + Math.sin(x) * 3, s);
      g.stroke();
    }
    g.fillStyle = 'rgba(40, 26, 16, 0.35)';
    for (let i = 0; i < 18; i += 1) {
      g.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 5, 20 + Math.random() * 50);
    }
  }, true);

  const leaf = canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    function spray(ox, oy, rot, scale, color) {
      g.save();
      g.translate(ox, oy);
      g.rotate(rot);
      g.scale(scale, scale);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(40, -18, 118, 4);
      g.quadraticCurveTo(48, 10, 0, 0);
      g.fill();
      g.strokeStyle = 'rgba(30, 50, 18, 0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(4, 0);
      g.lineTo(100, 2);
      g.stroke();
      g.restore();
    }
    spray(30, 150, -0.5, 1, '#6f9a42');
    spray(40, 170, -0.15, 1.05, '#7eaa4e');
    spray(36, 130, -0.85, 0.9, '#587e34');
    spray(50, 160, 0.25, 0.85, '#8fb85c');
    spray(24, 148, -1.15, 0.75, '#4d7230');
  });

  return { wall, roof, wood, stone, lattice, moon, glow, blossom, foliage, bark, leaf };
}

function hexAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const gch = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${gch}, ${b}, ${alpha})`;
}

export function srgb(hex) {
  return new THREE.Color(hex);
}
