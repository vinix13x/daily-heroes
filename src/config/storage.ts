import { defaultConfig } from './defaults';
import type { AppConfig } from './types';

const KEY = 'daily-heroes:config:v1';

/** Deep-merge a stored config over the defaults so new fields added later get sane values. */
export function normalizeConfig(raw: unknown): AppConfig {
  const def = defaultConfig();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<AppConfig>;
  const cfg: AppConfig = {
    ...def,
    ...r,
    version: 1,
    labels: { ...def.labels, ...(r.labels ?? {}) },
    videowall: { ...def.videowall, ...(r.videowall ?? {}) },
    schedule: def.schedule.map((d, i) => ({ ...d, ...(r.schedule?.[i] ?? {}) })),
    events: Array.isArray(r.events) ? r.events.map((e) => ({ ...def.events[0], ...e, days: [...(e.days ?? [])] })) : def.events,
    heroes: Array.isArray(r.heroes)
      ? r.heroes.map((h, i) => ({
          ...(def.heroes[i] ?? def.heroes[def.heroes.length - 1]),
          ...h,
          analyzer: { ...def.heroes[0].analyzer, ...(h.analyzer ?? {}) },
        }))
      : def.heroes,
  };
  return cfg;
}

export function loadConfig(): AppConfig {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return normalizeConfig(JSON.parse(s));
  } catch {
    /* storage unavailable or corrupted: fall back to defaults */
  }
  return defaultConfig();
}

export function saveConfig(cfg: AppConfig): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export function clearConfig() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

// ---------- IndexedDB: uploaded sprite sheets (too big for localStorage) ----------

const DB = 'daily-heroes';
const STORE = 'sheets';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export const sheetStore = {
  put: (key: string, blob: Blob) => tx('readwrite', (s) => s.put(blob, key)),
  get: (key: string) => tx<Blob | undefined>('readonly', (s) => s.get(key)),
  remove: (key: string) => tx('readwrite', (s) => s.delete(key)),
  keys: () => tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()),
};
