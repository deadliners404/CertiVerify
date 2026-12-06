// Small in-memory cache for AI responses. Cloud calls are the slowest thing in
// the app, and the same questions get asked repeatedly (a reviewer refreshing a
// page, a student asking the assistant twice). Entries expire so nothing stale
// survives a change of state.
const store = new Map();
const MAX_ENTRIES = 500;

export const cacheGet = (key) => {
  const hit = store.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  // Refresh recency so the eviction below drops genuinely cold entries.
  store.delete(key);
  store.set(key, hit);
  return hit.value;
};

export const cacheSet = (key, value, ttlMs = 5 * 60 * 1000) => {
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
};

export const cacheClear = () => store.clear();
export const cacheSize = () => store.size;
