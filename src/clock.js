// One village day lasts one real hour, and the hour comes from UTC.
// Every browser, including a public GitHub Pages copy, is on the same hour.
const MS_PER_WORLD_HOUR = (60 * 60 * 1000) / 24;

export function createClock() {
  return {
    now() {
      const absoluteHours = Date.now() / MS_PER_WORLD_HOUR;
      const hours = ((absoluteHours % 24) + 24) % 24;
      return { absoluteHours, hours };
    },
  };
}
