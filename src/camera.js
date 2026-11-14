const KEY = 'world001-camera-v6';

export function createCameraRig(camera) {
  const saved = read();
  const look = { x: 58, y: 9, z: 8 };
  const minRadius = 100;
  const maxRadius = 228;
  const minEl = 0.18;
  const maxEl = 0.5;
  const homeEl = 0.46;
  let azimuth = saved.azimuth;
  let elevation = saved.elevation;
  let radius = saved.radius;
  let azVel = 0;
  let elVel = 0;
  let zoomVel = 0;
  let saveAt = 0;
  let idleFor = 0;
  let auto = true;
  let returnHome = false;
  const pan = (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 180);

  function update(dt, input) {
    const maxAzVel = 0.46;
    const maxElVel = 0.22;
    const maxZoomVel = 42;
    const manual = input.left || input.right || input.up || input.down || input.zoomIn || input.zoomOut;
    if (manual) {
      auto = false;
      returnHome = false;
      idleFor = 0;
    } else if (!auto) {
      idleFor += dt;
      if (idleFor >= 20) {
        auto = true;
        returnHome = true;
      }
    }

    if (input.zoomIn) zoomVel -= 64 * dt;
    else if (input.zoomOut) zoomVel += 64 * dt;
    else if (returnHome && radius < maxRadius) {
      const gapR = maxRadius - radius;
      if (gapR < 0.2) {
        radius = maxRadius;
        zoomVel = 0;
      } else {
        const aim = Math.min(14, gapR * 0.7);
        zoomVel += (aim - zoomVel) * Math.min(1, 2.4 * dt);
      }
    } else zoomVel += (0 - zoomVel) * Math.min(1, 3.2 * dt);
    zoomVel = Math.max(-maxZoomVel, Math.min(maxZoomVel, zoomVel));
    radius += zoomVel * dt;
    if (radius < minRadius) {
      radius = minRadius;
      zoomVel = 0;
    }
    if (radius > maxRadius) {
      radius = maxRadius;
      zoomVel = 0;
    }

    if (input.right) azVel += 0.85 * dt;
    else if (input.left) azVel -= 0.85 * dt;
    else azVel += (0 - azVel) * Math.min(1, 2.4 * dt);

    if (input.up) elVel += 0.55 * dt;
    else if (input.down) elVel -= 0.55 * dt;
    else if (returnHome) {
      const gap = homeEl - elevation;
      const aim = Math.max(-0.15, Math.min(0.15, gap * 1.4));
      elVel += (aim - elVel) * Math.min(1, 2.4 * dt);
      if (Math.abs(gap) < 0.008 && radius >= maxRadius - 0.001) returnHome = false;
    } else elVel += (0 - elVel) * Math.min(1, 3.2 * dt);

    azVel = Math.max(-maxAzVel, Math.min(maxAzVel, azVel));
    elVel = Math.max(-maxElVel, Math.min(maxElVel, elVel));

    azimuth += (azVel + (auto ? pan : 0)) * dt;
    azimuth = Math.atan2(Math.sin(azimuth), Math.cos(azimuth));
    elevation += elVel * dt;
    if (elevation < minEl) {
      elevation = minEl;
      elVel = 0;
    }
    if (elevation > maxEl) {
      elevation = maxEl;
      elVel = 0;
    }

    const horiz = radius * Math.cos(elevation);
    const y = radius * Math.sin(elevation);
    camera.position.set(
      look.x + horiz * Math.sin(azimuth),
      look.y + y,
      look.z + horiz * Math.cos(azimuth),
    );
    camera.lookAt(look.x, look.y, look.z);

    saveAt += dt;
    if (!manual && saveAt > 0.8) {
      saveAt = 0;
      localStorage.setItem(KEY, JSON.stringify({ azimuth, elevation, radius }));
    }
  }

  update(0, { left: false, right: false, up: false, down: false, zoomIn: false, zoomOut: false });
  return { update };
}

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '');
    if (Number.isFinite(parsed.azimuth) && Number.isFinite(parsed.elevation)) {
      const radius = Number.isFinite(parsed.radius) ? parsed.radius : 228;
      return {
        azimuth: parsed.azimuth,
        elevation: Math.max(0.18, Math.min(0.5, parsed.elevation)),
        radius: Math.max(100, Math.min(228, radius)),
      };
    }
  } catch (err) {
    // A missing camera memory just opens on the south view.
  }
  return { azimuth: 0.18, elevation: 0.46, radius: 228 };
}
