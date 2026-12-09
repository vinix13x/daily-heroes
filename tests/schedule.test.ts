import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../src/config/defaults';
import { normalizeConfig } from '../src/config/storage';
import { activeEvent, computeStatus, nextStart } from '../src/core/schedule';
import { formatCountdown, zonedParts, zonedToEpoch } from '../src/core/time';

// America/Fortaleza is UTC-3 all year (no DST): local 08:00 = 11:00Z
const at = (iso: string) => Date.parse(iso + '-03:00');
const cfg = defaultConfig();

describe('time zone', () => {
  it('reads wall-clock parts in America/Fortaleza', () => {
    const p = zonedParts(Date.parse('2026-12-08T11:30:15Z'), 'America/Fortaleza');
    expect(p).toMatchObject({ year: 2026, month: 12, day: 8, hour: 8, minute: 30, second: 15, weekday: 2 });
  });
  it('converts wall-clock time back to epoch', () => {
    expect(zonedToEpoch(2026, 12, 8, 8, 0, 0, 'America/Fortaleza')).toBe(Date.parse('2026-12-08T11:00:00Z'));
  });
  it('is independent from the machine time zone (São Paulo display, Fortaleza rules)', () => {
    expect(zonedParts(Date.parse('2026-12-09T02:59:59Z'), 'America/Fortaleza').day).toBe(8);
    expect(zonedParts(Date.parse('2026-12-09T03:00:00Z'), 'America/Fortaleza').day).toBe(9);
  });
  it('formats countdowns', () => {
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(3723_000)).toBe('01:02:03');
    expect(formatCountdown(65 * 3600_000)).toBe('65:00:00');
    expect(formatCountdown(1500)).toBe('00:00:02'); // rounds up: never shows 0 before the time
    expect(formatCountdown(120 * 3600_000)).toBe('5D 00:00:00');
  });
});

describe('periods (Tuesday 2026-12-08)', () => {
  const cases: [string, string, string, number][] = [
    ['2026-12-08T06:30:00', 'before', 'TEMPO PARA INICIAR A MISSÃO', 90 * 60],
    ['2026-12-08T08:00:00', 'morning', 'TEMPO PARA O ALMOÇO', 4 * 3600],
    ['2026-12-08T11:59:59', 'morning', 'TEMPO PARA O ALMOÇO', 1],
    ['2026-12-08T12:00:00', 'lunch', 'INTERVALO DOS HERÓIS', 3600],
    ['2026-12-08T12:45:30', 'lunch', 'INTERVALO DOS HERÓIS', 14 * 60 + 30],
    ['2026-12-08T13:00:00', 'afternoon', 'TEMPO PARA FINALIZAR A MISSÃO', 5 * 3600],
    ['2026-12-08T17:59:00', 'afternoon', 'TEMPO PARA FINALIZAR A MISSÃO', 60],
    ['2026-12-08T18:00:00', 'after', 'MISSÃO CUMPRIDA', 14 * 3600],
  ];
  for (const [t, period, label, secs] of cases) {
    it(`${t.slice(11)} → ${period}`, () => {
      const s = computeStatus(cfg, at(t));
      expect(s.period).toBe(period);
      expect(s.label).toBe(label);
      expect(s.remainingMs / 1000).toBe(secs);
    });
  }
  it('flags the final stretch in the last 10 minutes', () => {
    expect(computeStatus(cfg, at('2026-12-08T17:49:59')).finalStretch).toBe(false);
    expect(computeStatus(cfg, at('2026-12-08T17:50:00')).finalStretch).toBe(true);
  });
});

describe('friday and weekend', () => {
  it('friday ends at 17:00', () => {
    const s = computeStatus(cfg, at('2026-12-11T16:00:00'));
    expect(s.period).toBe('afternoon');
    expect(s.remainingMs).toBe(3600_000);
  });
  it('friday after 17:00 counts down to monday 08:00', () => {
    const s = computeStatus(cfg, at('2026-12-11T17:00:00'));
    expect(s.period).toBe('after');
    expect(s.targetMs).toBe(at('2026-12-14T08:00:00'));
    expect(formatCountdown(s.remainingMs)).toBe('63:00:00');
  });
  it('saturday and sunday are rest days', () => {
    for (const d of ['2026-12-12T10:00:00', '2026-12-13T23:00:00']) {
      const s = computeStatus(cfg, at(d));
      expect(s.period).toBe('off');
      expect(s.label).toBe('HERÓIS EM DESCANSO');
      expect(s.targetMs).toBe(at('2026-12-14T08:00:00'));
    }
  });
  it('next start skips disabled days', () => {
    expect(nextStart(cfg, at('2026-12-12T10:00:00'))?.weekday).toBe(1);
  });
});

describe('events', () => {
  const ids = (iso: string) => activeEvent(cfg, at(iso))?.def.id ?? null;
  it('fires at the right moments', () => {
    expect(ids('2026-12-08T07:59:59')).toBe(null);
    expect(ids('2026-12-08T08:00:00')).toBe('start');
    expect(ids('2026-12-08T08:00:13')).toBe('start');
    expect(ids('2026-12-08T08:00:14')).toBe(null);
    expect(ids('2026-12-08T12:00:05')).toBe('lunch');
    expect(ids('2026-12-08T13:00:05')).toBe('return');
    expect(ids('2026-12-08T17:50:02')).toBe('final');
    expect(ids('2026-12-08T18:00:02')).toBe('done');
  });
  it('friday end unlocks the weekend (and not the regular one)', () => {
    expect(ids('2026-12-11T16:50:00')).toBe('final');
    expect(ids('2026-12-11T17:00:01')).toBe('weekend');
  });
  it('no events on the weekend', () => {
    expect(ids('2026-12-12T08:00:01')).toBe(null);
  });
  it('resumes mid-event after a reload (pure function of time)', () => {
    const e = activeEvent(cfg, at('2026-12-08T12:00:07'));
    expect(e?.elapsedMs).toBe(7000);
  });
  it('supports custom dated celebrations', () => {
    const c = normalizeConfig(defaultConfig());
    c.events.push({ ...c.events[0], id: 'niver', title: 'PARABÉNS!', anchor: 'time', time: '10:00', date: '12-08', days: [0, 1, 2, 3, 4, 5, 6], style: 'custom' });
    expect(activeEvent(c, at('2026-12-08T10:00:03'))?.def.id).toBe('niver');
    expect(activeEvent(c, at('2026-12-09T10:00:03'))).toBe(null);
  });
  it('follows edited schedules', () => {
    const c = normalizeConfig(defaultConfig());
    c.schedule[2] = { enabled: true, start: '09:00', lunchStart: '12:30', lunchEnd: '13:30', end: '17:00' };
    expect(activeEvent(c, at('2026-12-08T09:00:01'))?.def.id).toBe('start');
    expect(activeEvent(c, at('2026-12-08T16:50:01'))?.def.id).toBe('final');
    const s = computeStatus(c, at('2026-12-08T13:00:00'));
    expect(s.period).toBe('lunch');
  });
});

describe('config storage', () => {
  it('fills missing fields from defaults', () => {
    const c = normalizeConfig({ timeZone: 'America/Fortaleza', videowall: { bezelX: 30 } });
    expect(c.videowall.bezelX).toBe(30);
    expect(c.videowall.cols).toBe(2);
    expect(c.heroes).toHaveLength(11);
    expect(c.schedule).toHaveLength(7);
  });
});

describe('rev 2: daily, sexta 17:00, heróis 09 e 10', () => {
  const ids = (iso: string) => activeEvent(cfg, at(iso))?.def.id ?? null;
  it('daily dispara às 08:15 nos dias úteis', () => {
    expect(ids('2026-12-09T08:15:05')).toBe('daily');
    expect(ids('2026-12-11T08:15:05')).toBe('daily');
    expect(ids('2026-12-12T08:15:05')).toBe(null);
  });
  it('almoço de 12:00 às 13:00', () => {
    expect(computeStatus(cfg, at('2026-12-09T12:30:00')).period).toBe('lunch');
    expect(computeStatus(cfg, at('2026-12-09T13:00:00')).period).toBe('afternoon');
  });
  it('migra configuração salva antiga sem perder nomes', () => {
    const old = JSON.parse(JSON.stringify(defaultConfig()));
    delete old.rev;
    old.schedule[5].end = '15:00';
    old.events = old.events.filter((e: { id: string }) => e.id !== 'daily');
    old.heroes[0].name = 'FULANO';
    old.heroes[8] = { ...old.heroes[10], id: 'heroi-9', sheet: null, visible: false };
    const c = normalizeConfig(old);
    expect(c.schedule[5].end).toBe('17:00');
    expect(c.events.map((e) => e.id)).toContain('daily');
    expect(c.heroes[0].name).toBe('FULANO');
    expect(c.heroes[8].sheet).toEqual({ kind: 'builtin', id: 'heroi-09' });
    expect(c.rev).toBe(2);
  });
});
