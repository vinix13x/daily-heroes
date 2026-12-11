import { CONFIG_REV, applyPodLayout, applyPodNames, arqueiroHero,
  noturnoHero, defaultConfig } from './defaults';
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
  return migrate(cfg, r.rev ?? 1);
}

/**
 * Aplica mudanças dos padrões a uma configuração já salva, sem apagar o que foi personalizado.
 * rev 2: sexta até 17:00, evento da Daily às 08:15, heróis 09 e 10.
 */
function migrate(cfg: AppConfig, rev: number): AppConfig {
  if (rev >= CONFIG_REV) return cfg;
  const def = defaultConfig();
  const out = { ...cfg, rev: CONFIG_REV };
  if (rev < 2) {
    const fri = out.schedule[5];
    if (fri && fri.end === '15:00') out.schedule = out.schedule.map((d, i) => (i === 5 ? { ...d, end: '17:00' } : d));
    if (!out.events.some((e) => e.id === 'daily')) {
      const daily = def.events.find((e) => e.id === 'daily')!;
      const i = out.events.findIndex((e) => e.id === 'start');
      out.events = [...out.events.slice(0, i + 1), daily, ...out.events.slice(i + 1)];
    }
    out.heroes = out.heroes.map((h) => {
      const d = def.heroes.find((x) => x.id === h.id);
      if (!d || !d.sheet || h.sheet) return h;
      if (d.sheet.kind === 'builtin' && (d.sheet.id === 'heroi-09' || d.sheet.id === 'heroi-10' || d.sheet.id === 'heroi-27')) return { ...d };
      return h;
    });
  }
  if (rev < 3) {
    out.events = out.events.map((e) => (e.id === 'daily' ? { ...e, time: '08:17' } : e));
    if (!out.events.some((e) => e.id === 'dailyEnd')) {
      const end = def.events.find((e) => e.id === 'dailyEnd')!;
      const i = out.events.findIndex((e) => e.id === 'daily');
      out.events = [...out.events.slice(0, i + 1), end, ...out.events.slice(i + 1)];
    }
  }
  if (rev < 5 && !out.heroes.some((h) => h.id === 'lider')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'lider')!];
  }
  if (rev < 15 && !out.heroes.some((h) => h.id === 'heroi-formiga')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-formiga')!];
  }
  if (rev < 14 && !out.heroes.some((h) => h.id === 'heroi-manopla')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-manopla')!];
  }
  if (rev < 13 && !out.heroes.some((h) => h.id === 'heroi-bastoes')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-bastoes')!];
  }
  if (rev < 12 && !out.heroes.some((h) => h.id === 'heroi-estrela')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-estrela')!];
  }
  if (rev < 11 && !out.heroes.some((h) => h.id === 'heroi-pantera')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-pantera')!];
  }
  if (rev < 10 && !out.heroes.some((h) => h.id === 'heroi-mercenario')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-mercenario')!];
  }
  if (rev < 9 && !out.heroes.some((h) => h.id === 'heroi-verde')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-verde')!];
  }
  if (rev < 8 && !out.events.some((e) => e.id === 'sorteio')) {
    const s = def.events.find((e) => e.id === 'sorteio')!;
    const i = out.events.findIndex((e) => e.id === 'lunch');
    out.events = i < 0 ? [...out.events, s] : [...out.events.slice(0, i), s, ...out.events.slice(i)];
  }
  if (rev < 7 && !out.heroes.some((h) => h.id === 'heroi-laser')) {
    out.heroes = [...out.heroes, def.heroes.find((h) => h.id === 'heroi-laser')!];
  }
  if (rev < 6) {
    // líder saiu da emenda central das TVs
    const l = def.heroes.find((h) => h.id === 'lider')!;
    out.heroes = out.heroes.map((h) => (h.id === 'lider' ? { ...h, x: l.x, y: l.y, namePosition: l.namePosition } : h));
  }
  if (rev < 4) {
    const end = def.events.find((e) => e.id === 'dailyEnd')!;
    out.events = out.events.map((e) => (e.id === 'dailyEnd' ? { ...end, enabled: e.enabled } : e));
  }
  if (rev < 18) {
    // herói 01 trocado pelo do visor com raio óptico
    const d = def.heroes.find((h) => h.id === 'heroi-1')!;
    out.heroes = out.heroes.map((h) =>
      h.id === 'heroi-1' ? { ...h, sheet: d.sheet, mode: d.mode, idle: d.idle, action: d.action, speed: d.speed, actionEvery: d.actionEvery, pingpong: d.pingpong, analyzer: d.analyzer } : h,
    );
  }
  if (rev < 17) {
    // fundo Syslae: cada herói na cápsula do seu número (feito por último, depois de todos os heróis existirem)
    out.heroes = applyPodLayout(out.heroes);
  }
  if (rev < 19) {
    // nomes das pessoas acima da cabeça (depois do layout das cápsulas)
    out.heroes = applyPodNames(out.heroes);
  }
  if (rev < 20) {
    // fundo v3 com 20 cápsulas: Rarysson na 19 e todo mundo reposicionado
    if (!out.heroes.some((h) => h.id === 'heroi-arqueiro')) out.heroes = [...out.heroes, arqueiroHero()];
    out.heroes = applyPodLayout(out.heroes);
  }
  if (rev < 21) {
    // Gloria (cápsula 16) saiu da empresa
    out.heroes = applyPodNames(out.heroes);
  }
  if (rev < 22) {
    // Vinicius na cápsula 20
    if (!out.heroes.some((h) => h.id === 'heroi-noturno')) out.heroes = [...out.heroes, noturnoHero()];
    out.heroes = applyPodLayout(out.heroes);
  }
  // troca o boneco de um herói pelo padrão atual (folha, animação e lado), mantendo posição e nome
  const trocarBoneco = (id: string) => {
    const d = def.heroes.find((h) => h.id === id)!;
    out.heroes = out.heroes.map((h) =>
      h.id === id ? { ...h, sheet: d.sheet, mode: d.mode, idle: d.idle, action: d.action, speed: d.speed, actionEvery: d.actionEvery, pingpong: d.pingpong, analyzer: d.analyzer, mirror: d.mirror, idleHold: d.idleHold, extraActions: d.extraActions, blink: d.blink, lift: d.lift, refHeight: d.refHeight, shift: d.shift, form: d.form, breathe: d.breathe, teleport: d.teleport } : h,
    );
  };
  // Ramon (cápsula 3) trocado pelo simbionte preto (heroi-25, olha para a direita): 5 s parado respirando, depois os golpes
  if (rev < 25) trocarBoneco('heroi-3');
  // Jefferson (cápsula 2) trocado pelo traje vermelho com bastões (heroi-26, olha para a direita): 4 s parado respirando, depois os golpes
  if (rev < 27) trocarBoneco('heroi-2'); // e o mortal para trás (rev 27)
  // Hudson (cápsula 10) trocado pelo traje amarelo e azul com garras (heroi-27, olha para a direita): 3 s parado respirando, depois os golpes
  if (rev < 29) trocarBoneco('heroi-10'); // e o salto com as garras (rev 29)
  // Denis (cápsula 8) trocado pelo uniforme amarelo com capa branca (heroi-28, olha para a direita): 3 s parado respirando, depois os golpes
  if (rev < 31) trocarBoneco('heroi-8'); // e o voo (rev 31)
  // Matheus (cápsula 6) trocado pela roupa tática preta com rifle (heroi-29, olha para a esquerda): 3 s parado respirando, depois os movimentos
  if (rev < 33) trocarBoneco('heroi-6'); // e os chutes (rev 33)
  // Gabriel (cápsula 12) trocado pela jaqueta preta e óculos (heroi-30, olha para a direita): 3 s parado respirando, depois coça a cabeça
  if (rev < 56) {
    // Cláudia com camisa azul-clara (rev 53) a transformação verde (rev 54) a corrida verde por 1 min 10 s (rev 55) e os socos (rev 56), do tamanho das outras cápsulas do fundo (o boneco antigo era 8% maior)
    trocarBoneco('heroi-estrela');
    out.heroes = out.heroes.map((h) => (h.id === 'heroi-estrela' && h.height > 0.11 ? { ...h, height: 0.11 } : h));
  }
  if (rev < 52) trocarBoneco('heroi-5'); // Fabrício com a roupa preta e capa vermelha (rev 48), a levitação com raios (rev 49) todos os quadros na mesma escala (rev 50) os círculos mágicos (rev 51) e o cabelo menor (rev 52)
  if (rev < 47) trocarBoneco('heroi-4'); // Alberis com o feiticeiro (rev 43), os escudos (rev 44), o portal (rev 45) o teleporte entre as cápsulas 4 e 16 (rev 46) e o sumiço de 2 s entre os portais (rev 47)
  if (rev < 42) trocarBoneco('heroi-laser'); // Edson com o uniforme azul (rev 41) e o pescoço esticado (rev 42)
  if (rev < 40) trocarBoneco('heroi-1'); // Carlos com a rajada de laser para cima (rev 40)
  if (rev < 57) trocarBoneco('heroi-arqueiro'); // Rarysson com o rosto novo, a piscada e a folha heroi-38 (rev 57)
  if (rev < 37) trocarBoneco('heroi-verde'); // transformação (rev 35), forma verde (rev 36), 1 min humano / 5 min verde (rev 37)
  return out;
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
