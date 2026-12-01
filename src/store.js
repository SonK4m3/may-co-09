// Every trip to localStorage goes through here: one place that knows the keys,
// one place that survives a browser in private mode, and one place to change
// when the shape of a saved value moves.
//
// The store is injected, so tests can use a plain object instead of a browser.

const KEYS = {
  tally: "mayco09.tally",
  settings: "mayco09.settings",
  codex: "mayco09.codex",
  daily: "mayco09.daily",
};

export function memoryStore(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    removeItem: (key) => {
      delete data[key];
    },
    dump: () => ({ ...data }),
  };
}

export function browserStore() {
  try {
    const probe = "__mayco09__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return memoryStore();
  }
}

export function readJson(store, key, fallback) {
  try {
    const raw = store.getItem(key);
    if (raw === null || raw === undefined || raw === "") return fallback;
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(store, key, value) {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export { KEYS };
