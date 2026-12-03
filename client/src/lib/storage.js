function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function safeGet(key, storage = defaultStorage()) {
  try {
    if (!storage) return null;
    const v = storage.getItem(key);
    return v === undefined ? null : v;
  } catch {
    return null;
  }
}

export function safeSet(key, value, storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
