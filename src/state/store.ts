import { useSyncExternalStore } from 'react';
import { defaultConfig } from '../config/defaults';
import { loadConfig, saveConfig } from '../config/storage';
import type { AppConfig, EventDef, HeroConfig } from '../config/types';
import { activeEvent, computeStatus, type ActiveEvent, type Status } from '../core/schedule';
import { loadSheet, sheetKey, type LoadedSheet } from '../sprites/loader';

type Listener = () => void;

function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set(next: T | ((s: T) => T)) {
      state = typeof next === 'function' ? (next as (s: T) => T)(state) : next;
      listeners.forEach((l) => l());
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

// ---------------------------------------------------------------- clock

/**
 * Optional simulated time (for testing events): ?t=2026-12-11T14:58:00 in the URL,
 * or set from the settings panel. The offset keeps running in real time.
 */
function initialOffset(): number {
  try {
    const q = new URLSearchParams(location.search).get('t');
    if (q) {
      const target = Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(q) ? q : q + '-03:00');
      if (!Number.isNaN(target)) return target - Date.now();
    }
  } catch {
    /* ignore */
  }
  return 0;
}

export const clock = createStore({ offset: initialOffset(), frozen: false });
export const nowMs = () => Date.now() + clock.get().offset;

// ---------------------------------------------------------------- config

export const config = createStore<AppConfig>(typeof localStorage !== 'undefined' ? loadConfig() : defaultConfig());
export const saveState = createStore<{ saved: boolean; error: boolean }>({ saved: true, error: false });

let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function updateConfig(fn: (c: AppConfig) => AppConfig) {
  config.set(fn);
  saveState.set({ saved: false, error: false });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ok = saveConfig(config.get());
    saveState.set({ saved: ok, error: !ok });
  }, 250);
}

export function updateHero(id: string, patch: Partial<HeroConfig>) {
  updateConfig((c) => ({ ...c, heroes: c.heroes.map((h) => (h.id === id ? { ...h, ...patch } : h)) }));
}

export function updateEvent(id: string, patch: Partial<EventDef>) {
  updateConfig((c) => ({ ...c, events: c.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
}

// ---------------------------------------------------------------- live status (1 Hz)

export interface Live {
  now: number;
  status: Status;
  event: ActiveEvent | null;
}

export const preview = createStore<{ def: EventDef; startMs: number } | null>(null);

function computeLive(): Live {
  const now = nowMs();
  const cfg = config.get();
  let event = activeEvent(cfg, now);
  const pv = preview.get();
  if (pv) {
    const dur = Math.max(3, pv.def.durationSec) * 1000;
    if (now - pv.startMs < dur) event = { def: pv.def, startMs: pv.startMs, elapsedMs: now - pv.startMs, durationMs: dur };
    else preview.set(null);
  }
  return { now, status: computeStatus(cfg, now), event };
}

export const live = createStore<Live>(computeLive());

let tickTimer: ReturnType<typeof setTimeout> | undefined;
function tick() {
  live.set(computeLive());
  // re-align on the next wall-clock second every time (no drift, survives sleep/resume)
  const ms = nowMs();
  tickTimer = setTimeout(tick, 1000 - (ms % 1000) + 8);
}
export function startClock() {
  clearTimeout(tickTimer);
  tick();
}
config.subscribe(() => live.set(computeLive()));
clock.subscribe(() => live.set(computeLive()));
preview.subscribe(() => live.set(computeLive()));

export function previewEvent(def: EventDef) {
  preview.set({ def, startMs: nowMs() });
}

// ---------------------------------------------------------------- sprite sheets

export interface SheetState {
  status: 'loading' | 'ready' | 'error';
  sheet?: LoadedSheet;
  error?: string;
}
export const sheets = createStore<Record<string, SheetState>>({});

/** Loads every sheet referenced by the config (missing ones only). */
// folhas da briga (Edson x Gabriel): carregadas antes, para ninguém sumir quando a briga começa
const FOLHAS_EXTRA: Record<string, string> = { 'heroi-laser': 'heroi-34', 'heroi-verde': 'heroi-31' };

export function ensureSheets() {
  const cfg = config.get();
  const todos = [...cfg.heroes, ...cfg.heroes.filter((h) => FOLHAS_EXTRA[h.id]).map((h) => ({ ...h, sheet: { kind: 'builtin' as const, id: FOLHAS_EXTRA[h.id] } }))];
  for (const h of todos) {
    const key = sheetKey(h.sheet, h.analyzer);
    if (!key || !h.sheet) continue;
    if (sheets.get()[key]) continue;
    sheets.set((s) => ({ ...s, [key]: { status: 'loading' } }));
    loadSheet(h.sheet, h.analyzer)
      .then((sheet) => sheets.set((s) => ({ ...s, [key]: { status: 'ready', sheet } })))
      .catch((e: unknown) => sheets.set((s) => ({ ...s, [key]: { status: 'error', error: String((e as Error)?.message ?? e) } })));
  }
}
config.subscribe(ensureSheets);

// ---------------------------------------------------------------- pré-carregamento

/**
 * Tela de carregamento: espera as folhas de todos os heróis (recortadas e decodificadas), os fundos das cenas e as
 * fontes antes de mostrar o painel, para nada travar nem pipocar depois. PRELOAD_MAX_MS é o limite de segurança:
 * passado esse tempo o painel abre assim mesmo e quem faltar entra quando ficar pronto.
 */
const PRELOAD_MAX_MS = 120000;
/** a tela some em FADE_MS; a onda de entrada dos heróis começa quando ela já está sumindo */
export const PRELOAD_FADE_MS = 700;

export interface PreloadState {
  /** folhas prontas (ou com erro) / total */
  sheetsDone: number;
  sheetsTotal: number;
  imagesDone: number;
  imagesTotal: number;
  fonts: boolean;
  finished: boolean;
}
export const preload = createStore<PreloadState>({ sheetsDone: 0, sheetsTotal: 0, imagesDone: 0, imagesTotal: 0, fonts: false, finished: false });

/** Instante (performance.now) em que os heróis começam a entrar em onda, cápsula 1 → 20 (ver Hero). */
export const arrival = createStore<number | null>(null);

function finishPreload() {
  if (preload.get().finished) return;
  preload.set((p) => ({ ...p, finished: true }));
  arrival.set(performance.now() + PRELOAD_FADE_MS * 0.5);
}

function checkPreload() {
  const p = preload.get();
  if (p.finished) return;
  const st = Object.values(sheets.get());
  const sheetsDone = st.filter((s) => s.status !== 'loading').length;
  if (sheetsDone !== p.sheetsDone || st.length !== p.sheetsTotal) preload.set((q) => ({ ...q, sheetsDone, sheetsTotal: st.length }));
  const q = preload.get();
  if (q.sheetsTotal > 0 && q.sheetsDone >= q.sheetsTotal && q.imagesDone >= q.imagesTotal && q.fonts) finishPreload();
}
sheets.subscribe(checkPreload);

/** Começa o pré-carregamento das imagens fixas (fundos das cenas) e das fontes; as folhas vêm de ensureSheets. */
export function startPreload(images: string[]) {
  preload.set((p) => ({ ...p, imagesTotal: images.length }));
  for (const src of images) {
    const im = new Image();
    im.src = src;
    keepDecoded.push(im);
    im.decode()
      .catch(() => {})
      .then(() => {
        preload.set((p) => ({ ...p, imagesDone: p.imagesDone + 1 }));
        checkPreload();
      });
  }
  (document.fonts?.ready ?? Promise.resolve())
    .catch(() => {})
    .then(() => {
      preload.set((p) => ({ ...p, fonts: true }));
      checkPreload();
    });
  setTimeout(finishPreload, PRELOAD_MAX_MS);
  checkPreload();
}
/** mantém as imagens decodificadas na memória, para trocar de cena sem piscar */
const keepDecoded: HTMLImageElement[] = [];

// ---------------------------------------------------------------- ui

export const ui = createStore({ settingsOpen: false, tab: 'herois' as string, selectedHero: 'heroi-1' });

// ---------------------------------------------------------------- hooks

export function useStore<T>(s: { get: () => T; subscribe: (l: Listener) => () => void }): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}
