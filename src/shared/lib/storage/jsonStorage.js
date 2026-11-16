export function readJSON(key, fallback, storage = window.localStorage) {
  const rawValue = storage.getItem(key);
  if (rawValue === null) return fallback;

  try {
    return JSON.parse(rawValue);
  } catch (error) {
    console.error(`No se pudo leer el dato local "${key}".`, error);
    return fallback;
  }
}

export function writeJSON(key, value, storage = window.localStorage) {
  storage.setItem(key, JSON.stringify(value));
}

export function removeItem(key, storage = window.localStorage) {
  storage.removeItem(key);
}
