export function createInput() {
  const keys = new Set();
  const state = {
    left: false,
    right: false,
    up: false,
    down: false,
    zoomIn: false,
    zoomOut: false,
  };

  function sync() {
    state.left = keys.has('ArrowLeft');
    state.right = keys.has('ArrowRight');
    state.up = keys.has('ArrowUp');
    state.down = keys.has('ArrowDown');
    state.zoomIn = keys.has('KeyW');
    state.zoomOut = keys.has('KeyS');
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen was not available.', err);
    }
  }

  window.addEventListener('keydown', (event) => {
    keys.add(event.code);
    if (event.code.startsWith('Arrow')) event.preventDefault();
    sync();
    if (event.code === 'KeyF') toggleFullscreen();
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    sync();
  });

  window.addEventListener('blur', () => {
    keys.clear();
    sync();
  });

  let idleTimer = 0;
  window.addEventListener('mousemove', () => {
    document.body.classList.remove('idle');
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => document.body.classList.add('idle'), 2800);
  });

  window.addEventListener('dblclick', () => {
    toggleFullscreen();
  });

  return state;
}
