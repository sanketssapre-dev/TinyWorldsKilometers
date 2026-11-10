const KEY = 'world001-epoch';

// 12 real hours pass for each hour inside the world.
// One village day therefore lasts 12 real days.
const MS_PER_WORLD_HOUR = 12 * 60 * 60 * 1000;

function readEpoch() {
  const stored = localStorage.getItem(KEY);
  const parsed = stored == null ? NaN : Number(stored);
  if (Number.isFinite(parsed)) return parsed;
  // First visit opens in late morning, then never restarts at sunrise.
  const startHour = 15.35;
  const epoch = Date.now() - startHour * MS_PER_WORLD_HOUR;
  localStorage.setItem(KEY, String(epoch));
  return epoch;
}

export function createClock() {
  const epoch = readEpoch();

  return {
    now() {
      const absoluteHours = (Date.now() - epoch) / MS_PER_WORLD_HOUR;
      const hours = ((absoluteHours % 24) + 24) % 24;
      return { absoluteHours, hours };
    },
  };
}
