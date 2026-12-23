// The cache-clear route has no sign-in, so one caller can't keep a church's pages permanently uncached. Kept in
// memory per server instance: enough to blunt a loop, and far above what saving pages by hand reaches.
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 30;
const MAX_KEYS = 5000;
const hits = new Map<string, { start: number; count: number }>();

export const allowRevalidate = (key: string, now = Date.now()): boolean => {
  const entry = hits.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) {
    if (hits.size >= MAX_KEYS) hits.clear();
    hits.set(key, { start: now, count: 1 });
    return true;
  }
  entry.count++;
  return entry.count <= MAX_PER_WINDOW;
};
