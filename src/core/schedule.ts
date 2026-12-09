import type { AppConfig, DaySchedule, EventDef, PeriodId } from '../config/types';
import { addDays, parseHHMM, zonedParts, zonedToEpoch, type ZonedParts } from './time';

export interface DayTimes {
  start: number;
  lunchStart: number;
  lunchEnd: number;
  end: number;
}

export interface Status {
  period: PeriodId;
  label: string;
  /** instant the countdown is heading to */
  targetMs: number;
  remainingMs: number;
  /** progress of the current period 0..1 (1 when nothing is running) */
  progress: number;
  /** "reta final" — last N minutes before the end of the day */
  finalStretch: boolean;
  parts: ZonedParts;
  today: DayTimes | null;
  todaySchedule: DaySchedule;
  nextStartMs: number;
  nextStartWeekday: number;
}

/** Valid schedule = enabled + all four times parse and are in order. */
export function dayTimes(cfg: AppConfig, y: number, m: number, d: number, weekday: number): DayTimes | null {
  const s = cfg.schedule[weekday];
  if (!s || !s.enabled) return null;
  const st = parseHHMM(s.start), ls = parseHHMM(s.lunchStart), le = parseHHMM(s.lunchEnd), en = parseHHMM(s.end);
  if ([st, ls, le, en].some(Number.isNaN)) return null;
  const at = (min: number) => zonedToEpoch(y, m, d, Math.floor(min / 60), min % 60, 0, cfg.timeZone);
  // a day without lunch can use the same time for lunch start/end
  if (!(st < en)) return null;
  const lunchOk = st <= ls && ls <= le && le <= en;
  return {
    start: at(st),
    lunchStart: lunchOk ? at(ls) : at(en),
    lunchEnd: lunchOk ? at(le) : at(en),
    end: at(en),
  };
}

/** Next working-day start strictly after `nowMs` (searches up to 14 days ahead). */
export function nextStart(cfg: AppConfig, nowMs: number): { ms: number; weekday: number } | null {
  const p = zonedParts(nowMs, cfg.timeZone);
  for (let i = 0; i < 15; i++) {
    const [y, m, d] = addDays(p.year, p.month, p.day, i);
    const wd = (p.weekday + i) % 7;
    const t = dayTimes(cfg, y, m, d, wd);
    if (t && t.start > nowMs) return { ms: t.start, weekday: wd };
  }
  return null;
}

export function computeStatus(cfg: AppConfig, nowMs: number): Status {
  const parts = zonedParts(nowMs, cfg.timeZone);
  const today = dayTimes(cfg, parts.year, parts.month, parts.day, parts.weekday);
  const ns = nextStart(cfg, nowMs);
  const nextStartMs = ns?.ms ?? nowMs;
  const base = {
    parts,
    today,
    todaySchedule: cfg.schedule[parts.weekday],
    nextStartMs,
    nextStartWeekday: ns?.weekday ?? parts.weekday,
    finalStretch: false,
  };
  const L = cfg.labels;
  const mk = (period: PeriodId, label: string, from: number, to: number) => ({
    ...base,
    period,
    label,
    targetMs: to,
    remainingMs: Math.max(0, to - nowMs),
    progress: to > from ? Math.min(1, Math.max(0, (nowMs - from) / (to - from))) : 1,
  });

  if (!today) {
    // weekend / day off: count down to the next mission
    const prevEnd = nowMs - 86400000;
    return mk('off', L.off, prevEnd, nextStartMs);
  }
  if (nowMs < today.start) {
    const dayStart = zonedToEpoch(parts.year, parts.month, parts.day, 0, 0, 0, cfg.timeZone);
    return mk('before', L.before, dayStart, today.start);
  }
  if (nowMs < today.lunchStart) return mk('morning', L.morning, today.start, today.lunchStart);
  if (nowMs < today.lunchEnd) return mk('lunch', L.lunch, today.lunchStart, today.lunchEnd);
  if (nowMs < today.end) {
    const st = mk('afternoon', L.afternoon, today.lunchEnd, today.end);
    st.finalStretch = today.end - nowMs <= cfg.finalStretchMin * 60000;
    return st;
  }
  return mk('after', L.after, today.end, nextStartMs);
}

export interface ActiveEvent {
  def: EventDef;
  startMs: number;
  elapsedMs: number;
  durationMs: number;
}

function dateMatches(def: EventDef, p: ZonedParts): boolean {
  const v = def.date.trim();
  if (!v) return true;
  const mmdd = `${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  if (/^\d{2}-\d{2}$/.test(v)) return v === mmdd;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v === `${p.year}-${mmdd}`;
  return false;
}

/** Instant at which an event fires on the calendar day of `p` (null if it does not fire that day). */
export function eventTriggerMs(cfg: AppConfig, def: EventDef, p: ZonedParts): number | null {
  if (!def.enabled) return null;
  if (!def.days.includes(p.weekday)) return null;
  if (!dateMatches(def, p)) return null;
  let base: number;
  if (def.anchor === 'time') {
    const min = parseHHMM(def.time);
    if (Number.isNaN(min)) return null;
    base = zonedToEpoch(p.year, p.month, p.day, Math.floor(min / 60), min % 60, 0, cfg.timeZone);
  } else {
    const t = dayTimes(cfg, p.year, p.month, p.day, p.weekday);
    if (!t) return null;
    if ((def.anchor === 'lunchStart' || def.anchor === 'lunchEnd') && t.lunchStart === t.lunchEnd) return null;
    base = t[def.anchor];
  }
  return base + def.offsetMin * 60000;
}

/**
 * The event being celebrated right now, if any. Purely a function of the clock,
 * so a reload in the middle of an event resumes it at the right moment.
 */
export function activeEvent(cfg: AppConfig, nowMs: number): ActiveEvent | null {
  let best: ActiveEvent | null = null;
  // look at today and yesterday (an event may start just before midnight)
  for (const back of [0, 1]) {
    const p0 = zonedParts(nowMs - back * 86400000, cfg.timeZone);
    for (const def of cfg.events) {
      const t = eventTriggerMs(cfg, def, p0);
      if (t === null) continue;
      const dur = Math.max(3, def.durationSec) * 1000;
      if (nowMs >= t && nowMs < t + dur) {
        if (!best || t > best.startMs) best = { def, startMs: t, elapsedMs: nowMs - t, durationMs: dur };
      }
    }
  }
  return best;
}

/** Upcoming events of today (for the settings preview). */
export function todaysEvents(cfg: AppConfig, nowMs: number): { def: EventDef; at: number }[] {
  const p = zonedParts(nowMs, cfg.timeZone);
  return cfg.events
    .map((def) => ({ def, at: eventTriggerMs(cfg, def, p) }))
    .filter((e): e is { def: EventDef; at: number } => e.at !== null)
    .sort((a, b) => a.at - b.at);
}
