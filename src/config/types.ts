export interface DaySchedule {
  enabled: boolean;
  start: string; // "HH:MM"
  lunchStart: string;
  lunchEnd: string;
  end: string;
}

/** index 0 = domingo ... 6 = sábado */
export type WeekSchedule = DaySchedule[];

export type PeriodId = 'before' | 'morning' | 'lunch' | 'afternoon' | 'after' | 'off';

export type EventAnchor = 'start' | 'lunchStart' | 'lunchEnd' | 'end' | 'time';
export type EventStyle = 'start' | 'daily' | 'lunch' | 'return' | 'final' | 'done' | 'weekend' | 'kickoff' | 'custom';

export interface EventDef {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  anchor: EventAnchor;
  /** used when anchor = 'time' */
  time: string;
  /** minutes relative to the anchor (negative = before) */
  offsetMin: number;
  /** weekdays (0-6) on which it fires */
  days: number[];
  /** optional calendar date: "MM-DD" every year or "YYYY-MM-DD" once */
  date: string;
  durationSec: number;
  style: EventStyle;
  color: string;
}

export type SheetRef =
  | { kind: 'builtin'; id: string }
  | { kind: 'custom'; key: string; name: string };

export type AnimMode = 'loop' | 'poses' | 'leader';

export interface HeroConfig {
  id: string;
  name: string;
  visible: boolean;
  sheet: SheetRef | null;
  /** feet position, fraction of the scene (0-1) */
  x: number;
  y: number;
  /** character height as a fraction of the scene height */
  height: number;
  mirror: boolean;
  /** animation speed multiplier */
  speed: number;
  mode: AnimMode;
  /** frame indices (atlas order) */
  idle: number[];
  action: number[];
  pingpong: boolean;
  /** seconds between power moves (average) */
  actionEvery: number;
  /** '' = automatic (detected from the sprite) */
  color: string;
  /** name label vertical offset, fraction of scene height (positive = lower) */
  nameOffset: number;
  namePosition: 'below' | 'above' | 'none';
  /** modo loop: segundos parado no 1º quadro de idle antes de cada ação (a ação passa a ser sempre tocada) */
  idleHold?: number;
  /**
   * piscada: quadro → mesmo quadro de olhos fechados. Enquanto o herói mostra um desses quadros, pisca sozinho
   * de tempos em tempos (às vezes duas vezes seguidas), para o rosto não ficar parado.
   */
  blink?: Record<number, number>;
  /** com idleHold: outras sequências de ação, revezando com `action` a cada ciclo */
  extraActions?: number[][];
  /** com idleHold: altura do quadro acima do chão (fração da altura do herói), para saltos desenhados sem chão */
  lift?: Record<number, number>;
  /** altura de referência da folha em pixels (no lugar da medida automática), para manter o tamanho do corpo quando o
   *  desenho muda de altura (ex.: cabelo diminuído) */
  refHeight?: number;
  /** com idleHold: deslocamento horizontal do quadro (fração da altura do herói; positivo = para onde o desenho olha),
   * para quadros cujo pé de apoio não fica no meio do corpo (voo deitado) */
  shift?: Record<number, number>;
  /** com idleHold: some pelo portal no fim de cada rodada de ações (a última de `extraActions`) e reaparece na
   * cápsula `pod`, saindo de um portal (`exit`); lá faz tudo de novo e volta, em loop. pod 0 = sai no mesmo lugar. */
  teleport?: { pod: number; exit: number[] };
  /**
   * com idleHold: forma alternativa, contada desde que o programa abriu. Fica `human` segundos na forma normal
   * (parado respirando + `action`/`extraActions`), toca `into` (transformação), fica `seconds` segundos na forma
   * (parado em `idle` respirando por idleHold e fazendo `action`, em ciclos), toca `back` e recomeça.
   */
  form?: { human: number; into: number[]; seconds: number; idle: number; action: number[]; back: number[]; extraActions?: number[][] };
  /** multiplica a amplitude da respiração (1 = padrão) */
  breathe?: number;
  /** quadro fixo (briga): o animador não escolhe o quadro */
  quadro?: number;
  /** analyzer overrides */
  analyzer: { joinRadius: number; ignorePortrait: boolean; keepWide?: boolean };
}

export interface VideoWallConfig {
  cols: number;
  rows: number;
  /** total physical gap between two adjacent screens, in output pixels */
  bezelX: number;
  bezelY: number;
  /** extra safety margin around the horizontal seams (between top and bottom screens), in scene units */
  safeMargin: number;
  /**
   * extra safety margin around the vertical seams (between side-by-side screens), in scene units.
   * Maior que a outra: as TVs da empresa cortam a borda (overscan) e escondiam letras perto da divisão do meio.
   */
  safeMarginX: number;
  fit: 'contain' | 'cover';
  showGuides: boolean;
}

export interface PeriodLabels {
  before: string;
  morning: string;
  lunch: string;
  afternoon: string;
  after: string;
  off: string;
}

export interface AppConfig {
  version: 1;
  /** revisão dos padrões já aplicada a esta configuração (migrações) */
  rev?: number;
  timeZone: string;
  schedule: WeekSchedule;
  labels: PeriodLabels;
  heroes: HeroConfig[];
  events: EventDef[];
  videowall: VideoWallConfig;
  /** global animation speed multiplier */
  animationSpeed: number;
  /** 0..1.5 */
  particleIntensity: number;
  scanlines: boolean;
  /** minutes before the end when the clock enters "final stretch" mode */
  finalStretchMin: number;
  /** reload the page once a day at this hour ("" = never) – keeps long sessions fresh */
  dailyReload: string;
}
