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
  const PANEL_TOP = 900, PANEL_BOTTOM = 1272;
  const seam = wall?.seamsY.find((b) => b.center - b.half < PANEL_BOTTOM && b.center + b.half > PANEL_TOP);
  const above = seam ? seam.center - seam.half : 1050;
  const below = seam ? seam.center + seam.half : 1100;
  const dSize = Math.max(60, Math.min(digitSize, above - PANEL_TOP - 4));
  const digitsY = Math.min(906, above - dSize - 4);
  const room = PANEL_BOTTOM - Math.max(1100, below + 8);
  const showProgress = room >= 150;
  const k = Math.min(1, Math.max(0.5, room / (showProgress ? 150 : 104)));
  const labelY = Math.max(1108, below + 8);
  const labelSize = Math.round(46 * k), dateSize = Math.round(28 * k);
  const dateY = labelY + labelSize + Math.round(26 * k);
  const progY = dateY + dateSize + 28;
  return (
    <div className={cls}>
      <SeamLine className="clock-digits" text={digits} cx={CX} y={digitsY} fontSize={dSize} split="chars" letterSpacing={0.06} />
      <SeamLine className="clock-label" text={status.label} cx={CX} y={labelY} fontSize={labelSize} maxHalf={600} />
      <SeamLine
        className="clock-date"
        text={`${date}   ${time}`}
        cx={CX}
        y={dateY}
        fontSize={dateSize}
        maxHalf={640}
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
        y={586 * K}
        height={(672 - 586) * K}
        minGap={120}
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
