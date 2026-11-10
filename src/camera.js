const KEY = 'world001-camera-v6';

export function createCameraRig(camera) {
  const saved = read();
  const look = { x: 18, y: 4, z: 12 };
  const radius = 228;
  const minEl = 0.18;
  const maxEl = 0.5;
  let azimuth = saved.azimuth;
  let elevation = saved.elevation;
  let azVel = 0;
  let elVel = 0;
  let saveAt = 0;

  function update(dt, input) {
    const maxAzVel = 0.46;
    const maxElVel = 0.22;
    if (input.right) azVel += 0.85 * dt;
    else if (input.left) azVel -= 0.85 * dt;
    else azVel += (0 - azVel) * Math.min(1, 2.4 * dt);

    if (input.up) elVel += 0.55 * dt;
    else if (input.down) elVel -= 0.55 * dt;
    else elVel += (0 - elVel) * Math.min(1, 3.2 * dt);

    azVel = Math.max(-maxAzVel, Math.min(maxAzVel, azVel));
    elVel = Math.max(-maxElVel, Math.min(maxElVel, elVel));

    azimuth += azVel * dt;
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
    if (saveAt > 0.8) {
      saveAt = 0;
      localStorage.setItem(KEY, JSON.stringify({ azimuth, elevation }));
    }
  }

  update(0, { left: false, right: false, up: false, down: false });
  return { update };
}

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '');
    if (Number.isFinite(parsed.azimuth) && Number.isFinite(parsed.elevation)) {
      return {
        azimuth: parsed.azimuth,
        elevation: Math.max(0.18, Math.min(0.5, parsed.elevation)),
      };
    }
  } catch (err) {
    // A missing camera memory just opens on the south view.
  }
  return { azimuth: 0.18, elevation: 0.29 };
}
