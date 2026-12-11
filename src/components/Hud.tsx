import type { AppConfig, PeriodId } from '../config/types';
import { MONTH_SHORT, WEEKDAY_NAMES, WEEKDAY_SHORT, formatCountdown, pad2 } from '../core/time';
import { config, live, useStore } from '../state/store';
import { SeamLine, SeamSides, useWall } from './wall';

// background measured at 1672 px wide → scene is 3840 px wide
const K = 3840 / 1672;
const CX = 1920;

/** Clock panel: countdown, period label, date/time, period progress. */
export function ClockPanel() {
  const { status, now } = useStore(live);
  const p = status.parts;
  const digits = formatCountdown(status.remainingMs);
  const urgent = status.finalStretch;
  const resting = status.period === 'after' || status.period === 'off';
  const cls = `clock ${urgent ? 'is-urgent' : ''} ${resting ? 'is-resting' : ''} period-${status.period}`;
  const date = `${WEEKDAY_NAMES[p.weekday]} · ${pad2(p.day)} ${MONTH_SHORT[p.month - 1]} ${p.year}`;
  const time = `AGORA ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
  const digitSize = digits.length > 8 ? 112 : 136;
  const blink = Math.floor(now / 500) % 2 === 0;

  // keep the digits above the horizontal division and the texts below it
  const wall = useWall();
  // fundo Syslae: painel do relógio em bg 345–490 (cena 794–1128), cortado pela emenda das TVs em 1080.
  // Data e dígitos ficam acima da emenda; o rótulo do período, abaixo.
  const seam = wall?.seamsY.find((b) => b.center - b.half < 1128 && b.center + b.half > 830);
  const above = seam ? seam.center - seam.half : 1076;
  const below = seam ? seam.center + seam.half : 1080;
  const dateSize = 22;
  const dateY = 836;
  const dSize = Math.max(60, Math.min(digitSize > 112 ? 112 : 98, above - 882 - 6));
  const digitsY = 882;
  // lado de dentro do contorno do painel (medido no fundo) em cada linha, com folga; o contorno é chanfrado,
  // então fica mais estreito em cima (data) e embaixo (rótulo). Cada metade dividida na emenda fica centralizada no seu lado.
  const dateBounds: [number, number] = [1446, 2394];
  const digitsBounds: [number, number] = [1438, 2400];
  const labelBounds: [number, number] = [1506, 2330];
  const labelY = Math.max(1086, below + 6);
  const labelSize = Math.max(20, Math.min(34, 1124 - labelY));
  const showProgress = false;
  const progY = 0;
  return (
    <div className={cls}>
      <SeamLine className="clock-digits" text={digits} cx={CX} y={digitsY} fontSize={dSize} split="chars" letterSpacing={0.06} bounds={digitsBounds} />
      <SeamLine className="clock-label" text={status.label} cx={CX} y={labelY} fontSize={labelSize} bounds={labelBounds} />
      <SeamLine
        className="clock-date"
        text={`${date}   ${time}`}
        cx={CX}
        y={dateY}
        fontSize={dateSize}
        bounds={dateBounds}
      />
      {showProgress && (
        <div className="clock-progress" style={{ left: 620 * K, width: (1062 - 620) * K, top: progY }}>
          <div className="clock-progress-fill" style={{ width: `${(resting ? 1 : status.progress) * 100}%` }} />
          {urgent && blink && <div className="clock-progress-flash" />}
        </div>
      )}
    </div>
  );
}

function Icon({ kind }: { kind: 'start' | 'lunch' | 'end' | 'week' }) {
  // tiny generic pixel icons (drawn on an 8×8 grid)
  const px = (cells: string[], color: string) =>
    cells.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={color} /> : null)));
  const art = {
    start: px(['........', '.##.....', '.####...', '.######.', '.######.', '.####...', '.##.....', '........'], '#3dff9a'),
    lunch: px(['.#.#..#.', '.#.#.##.', '.###.##.', '..#..##.', '..#...#.', '..#...#.', '..#...#.', '........'], '#ffc93d'),
    end: px(['........', '.######.', '.######.', '.######.', '.######.', '.######.', '.######.', '........'], '#ff4058'),
    week: px(['.######.', '.#.#.##.', '.######.', '.#.#.#..', '.######.', '.#.#.#..', '.######.', '........'], '#7fe6ff'),
  }[kind];
  return (
    <svg className={`hud-icon icon-${kind}`} viewBox="0 0 8 8" shapeRendering="crispEdges">
      {art}
    </svg>
  );
}

function weekSummary(cfg: AppConfig): string[] {
  const groups: { from: number; to: number; end: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const s = cfg.schedule[d];
    if (!s.enabled) continue;
    const last = groups[groups.length - 1];
    const prevDay = last ? (last.to === 6 ? 0 : last.to + 1) : -1;
    if (last && last.end === s.end && prevDay === d) last.to = d;
    else groups.push({ from: d, to: d, end: s.end });
  }
  return groups.map((g) => `${WEEKDAY_SHORT[g.from]}${g.to !== g.from ? '–' + WEEKDAY_SHORT[g.to] : ''} ${g.end}`);
}

const ACTIVE: Record<PeriodId, 'start' | 'lunch' | 'end'> = {
  before: 'start',
  morning: 'lunch',
  lunch: 'lunch',
  afternoon: 'end',
  after: 'start',
  off: 'start',
};

/** Schedule bar under the clock (left half: start + lunch, right half: end + week). */
export function ScheduleBar() {
  const { status } = useStore(live);
  const cfg = useStore(config);
  const today = status.todaySchedule.enabled ? status.parts.weekday : status.nextStartWeekday;
  const s = cfg.schedule[today];
  const showToday = status.todaySchedule.enabled && status.period !== 'after';
  const dayTag = showToday ? '' : ` ${WEEKDAY_SHORT[status.nextStartWeekday]}`;
  const active = ACTIVE[status.period];
  const hasLunch = s.lunchStart !== s.lunchEnd;
  const week = weekSummary(cfg);
  const item = (key: 'start' | 'lunch' | 'end', label: string, value: string) => (
    <div className={`hud-item ${active === key ? 'is-active' : ''} ${key === 'lunch' && status.period === 'lunch' ? 'is-now' : ''}`}>
      <Icon kind={key} />
      <div className="hud-text">
        <div className="hud-label">{label}</div>
        <div className="hud-value">{value}</div>
      </div>
    </div>
  );
  return (
    <div className="schedule-bar">
      <SeamSides
        cx={CX}
        y={522 * K}
        height={(600 - 522) * K}
        minGap={120}
        bounds={[1396, 2442]}
        localScale={0.72 /* .schedule-bar { transform: scale(0.72) } em app.css */}
        left={
          <>
            {item('start', `INÍCIO${dayTag}`, s.start)}
            {hasLunch && item('lunch', 'ALMOÇO', `${s.lunchStart}–${s.lunchEnd}`)}
          </>
        }
        right={
          <>
            {item('end', `SAÍDA${dayTag}`, s.end)}
            <div className="hud-item hud-week">
              <Icon kind="week" />
              <div className="hud-text">
                {week.slice(0, 3).map((w) => (
                  <div key={w} className="hud-week-line">
                    {w}
                  </div>
                ))}
              </div>
            </div>
          </>
        }
      />
    </div>
  );
}

/** Cena do escritório: faixa de cima com o contador grande e os horários. */
export function OfficeHud({ altura }: { altura: number }) {
  const { status } = useStore(live);
  const p = status.parts;
  const digits = formatCountdown(status.remainingMs);
  const urgent = status.finalStretch;
  const resting = status.period === 'after' || status.period === 'off';
  const cls = `clock office-clock ${urgent ? 'is-urgent' : ''} ${resting ? 'is-resting' : ''} period-${status.period}`;
  const date = `${WEEKDAY_NAMES[p.weekday]} · ${pad2(p.day)} ${MONTH_SHORT[p.month - 1]} ${p.year}`;
  const time = `AGORA ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
  return (
    <div className="office-top" style={{ height: altura }}>
      <div className={cls}>
        <SeamLine className="clock-label" text={status.label} cx={CX} y={70} fontSize={60} maxHalf={1700} />
        <SeamLine className="clock-digits" text={digits} cx={CX} y={185} fontSize={digits.length > 8 ? 220 : 260} split="chars" letterSpacing={0.06} />
        <SeamLine className="clock-date" text={`${date}   ${time}`} cx={CX} y={490} fontSize={38} maxHalf={1700} />
      </div>
      <div className="office-schedule" style={{ transform: `translateY(${560 - 522 * K}px) scale(1.7)`, transformOrigin: `${CX}px ${522 * K}px` }}>
        <ScheduleBar />
      </div>
    </div>
  );
}
