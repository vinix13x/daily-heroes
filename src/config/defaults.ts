import type { AppConfig, DaySchedule, EventDef, HeroConfig } from './types';

/** Scene design resolution (4K). Every position is expressed relative to it. */
export const SCENE_W = 3840;
export const SCENE_H = 2160;

/** The 11 platforms of the background (feet point, fraction of the scene). */
export interface Platform {
  id: string;
  label: string;
  x: number;
  y: number;
  /** default character height for this depth */
  height: number;
  /** characters on the right half face the centre */
  mirror: boolean;
}

// measured on the 1672×941 background
const P = (id: string, label: string, bx: number, by: number, height: number): Platform => ({
  id,
  label,
  x: +(bx / 1672).toFixed(4),
  y: +(by / 941).toFixed(4),
  height,
  mirror: bx > 836,
});

export const PLATFORMS: Platform[] = [
  P('p1', 'Mezanino · esquerda externa', 190, 322, 0.15),
  P('p2', 'Mezanino · esquerda interna', 457, 322, 0.15),
  P('p3', 'Mezanino · direita interna', 1215, 322, 0.15),
  P('p4', 'Mezanino · direita externa', 1483, 322, 0.15),
  P('p5', 'Nível médio · esquerda', 349, 536, 0.165),
  P('p6', 'Nível médio · direita', 1326, 536, 0.165),
  P('p7', 'Piso · esquerda (fundo)', 206, 757, 0.19),
  P('p8', 'Piso · direita (fundo)', 1470, 757, 0.19),
  P('p9', 'Piso · esquerda (frente)', 440, 862, 0.2),
  P('p10', 'Piso · direita (frente)', 1235, 862, 0.2),
  P('p11', 'Disco central', 836, 772, 0.18),
  P('p14', 'Disco central · lado esquerdo', 650, 830, 0.18),
  P('p15', 'Disco central · lado direito', 1022, 830, 0.18),
  P('p16', 'Piso · canto esquerdo (frente)', 85, 912, 0.18),
  P('p17', 'Piso · canto direito (frente)', 1580, 912, 0.215),
  P('p18', 'Nível médio · esquerda interna', 480, 536, 0.165),
  P('p19', 'Nível médio · direita interna', 1192, 536, 0.165),
  P('p20', 'Mezanino · canto esquerdo', 78, 322, 0.15),
  P('p13', 'Mezanino · ao lado do herói 03', 992, 322, 0.165),
  P('p12', 'Mezanino · ao lado do herói 02 (líder)', 680, 322, 0.165),
];

export const BUILTIN_SHEETS = ['heroi-01', 'heroi-02', 'heroi-03', 'heroi-04', 'heroi-05', 'heroi-06', 'heroi-07', 'heroi-08', 'heroi-09', 'heroi-10', 'heroi-11', 'heroi-12', 'heroi-13', 'heroi-14', 'heroi-15', 'heroi-16', 'heroi-17', 'heroi-18', 'heroi-19', 'heroi-20', 'heroi-21', 'heroi-22', 'heroi-23', 'heroi-24', 'heroi-25', 'heroi-26', 'heroi-27', 'heroi-28', 'heroi-29', 'heroi-30', 'heroi-31', 'heroi-32', 'heroi-33', 'heroi-34', 'heroi-35', 'heroi-36', 'heroi-37', 'heroi-38'];

/** Revisão atual dos padrões (ver normalizeConfig). */
export const CONFIG_REV = 57;

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

interface HeroPreset {
  mirror?: boolean;
  sheet: string;
  platform: string;
  mode: HeroConfig['mode'];
  idle: number[];
  action: number[];
  pingpong?: boolean;
  speed?: number;
  actionEvery?: number;
  idleHold?: number;
  extraActions?: number[][];
  blink?: Record<number, number>;
  lift?: Record<number, number>;
  refHeight?: number;
  shift?: Record<number, number>;
  form?: HeroConfig['form'];
  breathe?: number;
  analyzer?: HeroConfig['analyzer'];
  teleport?: HeroConfig['teleport'];
}

/**
 * Ramon (heroi-25, 9 quadros + retrato). Linha 1: 0–1 parado, 2 andando, 3–4 correndo.
 * Linha 2: 5 agachado, 6 cabeça do simbionte rugindo, 7 golpe de garra, 8 espinhos no chão.
 * Linha 3 (scripts/montar-heroi-25.py): 9–14 transformação, de rosto descoberto até a máscara do simbionte com língua.
 * Fica 5 s parado no quadro 0 respirando; depois reveza: anda, corre, agacha, ruge, golpeia e espinhos / se transforma e destransforma.
 */
const RAMON: Omit<HeroPreset, 'sheet'> = {
  platform: 'p3',
  mirror: true,
  mode: 'loop',
  idle: [0],
  pingpong: false,
  action: [1, 2, 3, 4, 3, 5, 6, 6, 6, 7, 7, 8, 8, 5, 1],
  speed: 0.7,
  extraActions: [[9, 10, 11, 12, 13, 14, 14, 14, 14, 13, 12, 11, 10, 9]],
  idleHold: 5,
  breathe: 2.5,
};

/**
 * Jefferson (heroi-26, 17 quadros, sem retrato: o 1º quadro é o mais alto e enganaria a detecção).
 * Linha 1: 0 parado, 1 guarda, 2 saca um bastão, 3 os dois bastões. Linha 2: 4–5 golpes com rastro, 6 estocada, 7 pouso com poeira, 8 agachado.
 * Linha 3 (scripts/montar-heroi-26.py): 9 parado, 10 agacha, 11 decola, 12–14 mortal para trás, 15 descendo, 16 pouso.
 * Os quadros do mortal estão apoiados no chão na folha; a altura de cada um no ar vem de `lift` (medida na arte, ÷ altura de referência 344).
 * Fica 4 s parado no quadro 0 respirando; depois reveza: golpes com os bastões / mortal para trás.
 */
const JEFFERSON: Omit<HeroPreset, 'sheet'> = {
  platform: 'p2',
  mirror: false,
  mode: 'loop',
  idle: [0],
  pingpong: false,
  action: [1, 2, 3, 3, 4, 5, 4, 5, 6, 6, 7, 8, 8, 3, 2, 1],
  extraActions: [[10, 10, 11, 12, 13, 14, 15, 16, 16, 16, 10, 9]],
  // 60% da altura medida na arte (0.34/0.58/0.47/0.25): na altura cheia a cabeça sai do vidro da cápsula e cobre o nome
  lift: { 12: 0.2, 13: 0.35, 14: 0.28, 15: 0.15 },
  speed: 0.7,
  idleHold: 4,
  breathe: 2.5,
  analyzer: { joinRadius: 0, ignorePortrait: true },
};

/**
 * Hudson (heroi-27, 16 quadros, sem retrato: o 1º quadro é o mais alto e enganaria a detecção). Desenhado olhando para a direita.
 * Linha 1: 0 parado, 1 guarda, 2 avança, 3–4 golpes de garra com rastro, 5 estocada, 6 agachado na poeira, 7 agachado com as garras.
 * Linha 2 (scripts/montar-heroi-27.ts): 8 parado, 9 agacha, 10 decola, 11 no ar, 12 garras no alto, 13 mergulho, 14 impacto, 15 agachado nos destroços.
 * Os quadros do salto estão apoiados no chão na folha; a altura no ar vem de `lift` (60% da medida na arte, para caber na cápsula).
 * Fica 3 s parado no quadro 0 respirando; depois reveza: golpes de garra / salto com as garras.
 */
const HUDSON: Omit<HeroPreset, 'sheet'> = {
  platform: 'p7',
  mirror: false,
  mode: 'loop',
  idle: [0],
  pingpong: false,
  action: [1, 2, 3, 4, 5, 5, 4, 3, 6, 6, 7, 7, 1],
  extraActions: [[9, 9, 10, 11, 12, 12, 13, 14, 14, 15, 15, 9, 8]],
  // medida na arte: 0.33 / 0.52 / 0.23
  lift: { 11: 0.2, 12: 0.31, 13: 0.14 },
  speed: 0.7,
  idleHold: 3,
  breathe: 2.5,
  analyzer: { joinRadius: 0, ignorePortrait: true },
};

/**
 * Denis (heroi-28, 16 quadros, sem retrato: o 1º quadro é o mais alto e enganaria a detecção). Desenhado olhando para a direita;
 * a plataforma de origem (p10) fica à direita, então mirror: true = não vira na cápsula 8, do lado esquerdo.
 * Linha 1: 0 parado, 1–2 guarda, 3 prepara o soco, 4 soco com a capa esvoaçando, 5 guarda, 6 agachado na poeira, 7 guarda baixa.
 * Linhas 2–3 (scripts/montar-heroi-28.ts): 8–15 voo deitado com a capa ao vento (80% da escala, para caber na cápsula).
 * No voo: `lift` o põe no ar balançando de leve e `shift` (calculado pelo script) centraliza o corpo, que se apoiaria pelos pés.
 * Fica 3 s parado no quadro 0 respirando; depois reveza: golpes / agacha, voa duas voltas e pousa.
 */
const DENIS: Omit<HeroPreset, 'sheet'> = {
  platform: 'p10',
  mirror: true,
  mode: 'loop',
  idle: [0],
  pingpong: false,
  action: [1, 2, 3, 4, 4, 4, 5, 6, 6, 7, 7, 1],
  extraActions: [[7, 6, 8, 9, 10, 11, 12, 13, 14, 15, 8, 9, 10, 11, 12, 13, 14, 15, 6, 7]],
  lift: { 8: 0.3, 9: 0.32, 10: 0.34, 11: 0.32, 12: 0.3, 13: 0.32, 14: 0.34, 15: 0.32 },
  shift: { 8: -0.38, 9: -0.34, 10: -0.34, 11: -0.31, 12: -0.28, 13: -0.28, 14: -0.26, 15: -0.29 },
  speed: 0.7,
  idleHold: 3,
  breathe: 2.5,
  analyzer: { joinRadius: 0, ignorePortrait: true },
};

/**
 * Matheus (heroi-29, 8 quadros, sem retrato). Desenhado olhando para a ESQUERDA (ao contrário dos outros novos):
 * a plataforma de origem (p6) fica à direita, então mirror: false = não vira na cápsula 6, do lado direito, já de frente para o centro.
 * Linha 1: 0 parado, 1 rifle na mão, 2 guarda, 3 mira em pé. Linha 2: 4–5 correndo, 6 agachado na poeira, 7 mira ajoelhado.
 * Linhas 3–4 (scripts/montar-heroi-29.py): 8 guarda, 9–10 sobe o joelho, 11 chute alto, 12 chute baixo, 13 recolhe, 14 pisa na poeira, 15 guarda.
 * Fica 3 s parado no quadro 0 respirando; depois reveza: rifle, mira, corre, mira ajoelhado / sequência de chutes.
 */
const MATHEUS: Omit<HeroPreset, 'sheet'> = {
  platform: 'p6',
  mirror: false,
  mode: 'loop',
  idle: [0],
  pingpong: false,
  action: [1, 2, 1, 3, 3, 3, 4, 5, 4, 5, 6, 7, 7, 7, 6, 1],
  extraActions: [[8, 9, 10, 11, 11, 10, 12, 12, 13, 14, 15]],
  speed: 0.7,
  idleHold: 3,
  breathe: 2.5,
  analyzer: { joinRadius: 0, ignorePortrait: true },
};

/**
 * Animation presets per sheet (frame indices follow the automatic analysis: row by row, left to right).
 * Sheets made of distinct poses use the "poses" mode (each pose is held for a few seconds);
 * sheets made of animation sequences use the "loop" mode.
 */
const PRESETS: HeroPreset[] = [
  // herói 01 (09/12): visor + raio óptico. 0–2 parado; 10–22 mão no visor, carga e disparo (folha montada por scripts/montar-heroi-20.py)
  // 24–31 (10/12): rajada para cima — 24 normal, 25 visor acende, 26 faísca, 27–31 raios subindo e girando. Folha: rodar
  // montar-heroi-20.py e depois `python scripts/separar-colunas.py scripts/heroi-20-laser-original.png scripts/heroi-20-laser-separada.png 8`
  // e `npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-20.png src/assets/sprites/heroi-20.png scripts/heroi-20-laser-separada.png`.
  // A cada ~14 s reveza: disparo para a frente / rajada para cima.
  {
    sheet: 'heroi-20', platform: 'p1', mode: 'loop', idle: [0, 1, 2], action: range(10, 22), speed: 0.8, actionEvery: 14,
    extraActions: [[24, 25, 25, 26, 27, 28, 29, 30, 31, 30, 31, 30, 31, 29, 27, 26, 25, 24]],
  },
  // Jefferson (cápsula 2): traje vermelho com bastões, desenhado olhando para a direita
  { sheet: 'heroi-26', ...JEFFERSON },
  // Ramon (cápsula 3): simbionte preto, desenhado olhando para a direita (mirror igual ao lado da plataforma = sem virar)
  { sheet: 'heroi-25', ...RAMON },
  // Alberis (cápsula 4): feiticeiro de manto azul e capa vermelha (heroi-35). Quadros: 0 parado, 1 guarda, 2 punhos erguidos,
  // 3 agachado, 4 estica a mão, 5–6 mão aberta lançando o feitiço, 7 de pé; 8–15 escudos mágicos (8 parado, 9–10 mãos à frente,
  // 11 faísca, 12 primeiro círculo, 13–15 escudos dourados crescendo); 16–23 abre o portal (16 guarda, 17–18 faíscas na mão,
  // 19–23 portal crescendo); 24–31 entra no portal (24–25 ao lado do portal, 26 corre, 27 pula, 28 metade dentro,
  // 29–30 só o portal girando, 31 portal fechando num ponto de luz); 32–39 sai do portal (32 ponto de luz, 33–35 portal abrindo,
  // 36 cabeça saindo, 37 pula para fora, 38 cai agachado, 39 de pé com o portal sumindo).
  // Parado 3 s respirando e depois reveza: feitiço / escudos / portal (abre e entra). Ao entrar, some e sai pelo portal
  // na cápsula 16; lá faz tudo de novo e volta pela 4 (teleport), em loop.
  // `shift` (fração da altura, medido no desenho): 16–23 deixam os pés parados; 24–31 deixam o portal parado no lugar do 23;
  // 32–39 deixam o portal parado atrás dele e terminam com os pés no lugar da cápsula.
  // Folha montada com: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-35.png
  //   scripts/heroi-35-poses-original.png scripts/heroi-35-escudos-original.png
  //   scripts/heroi-35-portal-abre-original.png scripts/heroi-35-portal-entra-original.png scripts/heroi-35-portal-sai-original.png@1.35
  {
    sheet: 'heroi-35', platform: 'p4', mode: 'loop', idle: [0], pingpong: false,
    action: [1, 2, 2, 3, 4, 5, 6, 6, 6, 5, 4, 7, 7], speed: 0.7, idleHold: 3, breathe: 2.5,
    extraActions: [
      [9, 10, 11, 12, 13, 14, 15, 14, 15, 14, 15, 13, 10, 8],
      [16, 17, 18, 19, 20, 21, 22, 23, 23, 24, 25, 26, 27, 28, 29, 30, 31],
    ],
    // some no portal e sai pelo portal na cápsula 16 (vazia); lá faz tudo de novo e volta para a 4, em loop
    teleport: { pod: 16, exit: [32, 33, 34, 35, 35, 36, 37, 38, 39, 39] },
    shift: {
      16: 0.01, 17: 0.01, 18: 0.01, 19: 0.06, 20: 0.07, 21: 0.07, 22: 0.07, 23: 0.14,
      24: 0.12, 25: 0.09, 26: 0.09, 27: 0.37, 28: 0.41, 29: 0.45, 30: 0.46, 31: 0.46,
      32: -0.32, 33: -0.32, 34: -0.31, 35: -0.32, 36: -0.33, 37: -0.24, 38: -0.13, 39: -0.02,
    },
    analyzer: { joinRadius: 0, ignorePortrait: true },
  },
  // Fabrício (cápsula 5): roupa preta, capa vermelha e faixa azul na cabeça (heroi-36, olha para a
  // direita). Quadros: 0–1 parado, 2 guarda, 3 anda, 4–6 corre, 7 pula na poeira, 8 subindo, 9–10 voando;
  // 11–18 levita com raios (11 parado, 12 começa a flutuar na poeira, 13–14 sobe com pedras e aura azul, 15–16 esferas de
  // energia nas mãos, 17–18 raios descendo até o chão); 19–26 círculos mágicos (19 parado, 20 guarda, 21 mãos à frente,
  // 22–23 anéis azuis nas mãos, 24 anéis com runas, 25–26 selos mágicos grandes).
  // Parado 3 s respirando, depois reveza: corre, decola, voa e pousa / levita e solta os raios / conjura os círculos.
  // Os quadros no ar ficam apoiados no chão na folha: `lift` (fração da altura de referência 392, medido no desenho)
  // sobe cada um até a altura desenhada.
  // Folha montada por scripts/montar-heroi-36.ts: tira o retrato e amplia a 2ª linha (5–10), que na arte é ~16% menor,
  // para todos os quadros ficarem na escala do quadro parado.
  {
    sheet: 'heroi-36', platform: 'p5', mode: 'loop', idle: [0], pingpong: false,
    action: [2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 10, 9, 10, 8, 7, 3, 2, 1],
    extraActions: [
      [12, 13, 14, 15, 16, 17, 18, 17, 18, 17, 18, 16, 15, 14, 13, 12, 11],
      [20, 21, 22, 23, 24, 25, 26, 25, 26, 25, 26, 24, 23, 22, 21, 20, 19],
    ],
    speed: 0.7, idleHold: 3, breathe: 2.5,
    lift: { 8: 0.19, 9: 0.33, 10: 0.32, 15: 0.12, 16: 0.12 },
    // altura do quadro parado antes de diminuir o cabelo: o corpo continua do mesmo tamanho
    refHeight: 392,
    analyzer: { joinRadius: 0, ignorePortrait: true },
  },
  // Matheus (cápsula 6): roupa tática preta, braço metálico e rifle
  { sheet: 'heroi-29', ...MATHEUS },
  { sheet: 'heroi-04', platform: 'p9', mode: 'loop', idle: [0, 1], action: [2, 3], speed: 0.45, actionEvery: 16 },
  // Denis (cápsula 8): uniforme amarelo com capa branca
  { sheet: 'heroi-28', ...DENIS },
  // martelo: 5 quadros parados + golpe (levanta, carrega, raio, giro, volta)
  { sheet: 'heroi-09', platform: 'p8', mode: 'loop', idle: range(0, 4), action: range(5, 9), speed: 0.8, analyzer: { joinRadius: 0, ignorePortrait: true } },
  // Hudson (cápsula 10): garras, traje amarelo e azul
  { sheet: 'heroi-27', ...HUDSON },
];

const EMPTY_PLATFORMS = ['p11'];

export function platformById(id: string): Platform {
  return PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[0];
}

function hero(i: number, preset: HeroPreset | null, platformId: string): HeroConfig {
  const pl = platformById(platformId);
  return {
    id: `heroi-${i + 1}`,
    name: preset ? `HERÓI ${String(i + 1).padStart(2, '0')}` : `VAGA ${String(i + 1).padStart(2, '0')}`,
    visible: !!preset,
    sheet: preset ? { kind: 'builtin', id: preset.sheet } : null,
    x: pl.x,
    y: pl.y,
    height: pl.height,
    mirror: preset?.mirror ?? pl.mirror,
    speed: preset?.speed ?? 1,
    mode: preset?.mode ?? 'loop',
    idle: preset?.idle ?? [],
    action: preset?.action ?? [],
    pingpong: preset?.pingpong ?? true,
    actionEvery: preset?.actionEvery ?? 14,
    color: '',
    nameOffset: 0,
    namePosition: 'below',
    analyzer: preset?.analyzer ?? { joinRadius: 0, ignorePortrait: false },
    ...(preset?.idleHold ? { idleHold: preset.idleHold } : {}),
    ...(preset?.extraActions ? { extraActions: preset.extraActions } : {}),
    ...(preset?.blink ? { blink: preset.blink } : {}),
    ...(preset?.lift ? { lift: preset.lift } : {}),
    ...(preset?.refHeight ? { refHeight: preset.refHeight } : {}),
    ...(preset?.shift ? { shift: preset.shift } : {}),
    ...(preset?.form ? { form: preset.form } : {}),
    ...(preset?.teleport ? { teleport: preset.teleport } : {}),
    ...(preset?.breathe ?{ breathe: preset.breathe } : {}),
  };
}

const workday = (end: string): DaySchedule => ({ enabled: true, start: '08:00', lunchStart: '12:00', lunchEnd: '13:00', end });
const dayOff = (): DaySchedule => ({ enabled: false, start: '08:00', lunchStart: '12:00', lunchEnd: '13:00', end: '18:00' });

const ev = (e: Partial<EventDef> & Pick<EventDef, 'id' | 'title' | 'anchor' | 'style'>): EventDef => ({
  enabled: true,
  subtitle: '',
  time: '09:00',
  offsetMin: 0,
  days: [1, 2, 3, 4, 5],
  date: '',
  durationSec: 14,
  color: '',
  ...e,
});

export const DEFAULT_EVENTS: EventDef[] = [
  ev({ id: 'start', title: 'MISSÃO INICIADA', subtitle: 'BOM DIA, HERÓIS!', anchor: 'start', style: 'start' }),
  ev({ id: 'daily', title: 'HORA DA DAILY', subtitle: 'TODOS OS HERÓIS NA REUNIÃO!', anchor: 'time', time: '08:17', style: 'daily', durationSec: 30 }),
  ev({ id: 'dailyEnd', title: 'BOM EXPEDIENTE, HERÓIS!', subtitle: 'DAILY ENCERRADA · QUE O DIA DE HOJE SEJA LENDÁRIO!', anchor: 'time', time: '08:30', style: 'kickoff', durationSec: 40 }),
  ev({ id: 'sorteio', title: 'SORTEAR A LISTA DO ALMOÇO', subtitle: 'EDDSON, É COM VOCÊ!', anchor: 'time', time: '11:00', style: 'custom', durationSec: 30, color: '#ffd23f' }),
  ev({ id: 'lunch', title: 'HORA DE RECARREGAR AS ENERGIAS', subtitle: 'BOM ALMOÇO!', anchor: 'lunchStart', style: 'lunch' }),
  ev({ id: 'return', title: 'HERÓIS DE VOLTA À AÇÃO', subtitle: 'SEGUNDO TEMPO DA MISSÃO', anchor: 'lunchEnd', style: 'return' }),
  ev({ id: 'final', title: 'RETA FINAL', subtitle: '10 MINUTOS PARA ENCERRAR', anchor: 'end', offsetMin: -10, style: 'final' }),
  ev({ id: 'done', title: 'MISSÃO CUMPRIDA', subtitle: 'BOM DESCANSO, HERÓIS!', anchor: 'end', days: [1, 2, 3, 4], style: 'done', durationSec: 20 }),
  ev({ id: 'weekend', title: 'FINAL DE SEMANA DESBLOQUEADO', subtitle: 'MISSÃO CUMPRIDA · BOM FIM DE SEMANA!', anchor: 'end', days: [5], style: 'weekend', durationSec: 24 }),
];

/**
 * Líder: no centro do mezanino, olha a equipe de um lado ao outro.
 * Quadros: 0 frente, 1 olha p/ direita, 2 direita alto, 3 sério (cabeça baixa), 4 olhos fechados, 5 e 6 = 1 e 2 espelhados.
 */
export function leaderHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-11', platform: 'p12', mode: 'leader', idle: [0, 1, 2, 3, 4, 5, 6], action: [3] }, 'p12');
  return { ...h, id: 'lider', name: 'LÍDER', mirror: false, color: '#3dff9a' };
}

/** Edson (cápsula 11): uniforme azul com o 4 no peito (heroi-33). Quadros: 0 parado, 1 guarda, 2 punhos erguidos, 3 agachado,
 * 4 estica o braço, 5–6 braço esticado ao máximo, 7 de pé; 8–15 estica o pescoço (8 de pé, 9 guarda, 10–12 pescoço
 * esticando até o máximo, 13–14 recolhendo, 15 de pé). Parado 3 s respirando e depois reveza o braço e o pescoço esticados.
 * Folha montada com: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-33.png
 *   scripts/heroi-33-poses-original.png scripts/heroi-33-pescoco-original.png
 * Na briga com o Gabriel ele usa a folha heroi-34 (briga.ts). */
export function laserHero(): HeroConfig {
  const h = hero(0, {
    sheet: 'heroi-33', platform: 'p13', mode: 'loop', idle: [0], pingpong: false,
    action: [1, 2, 2, 3, 4, 5, 6, 6, 6, 5, 4, 7, 7], speed: 0.7, idleHold: 3, breathe: 2.5,
    extraActions: [[9, 10, 11, 12, 12, 12, 13, 14, 15, 15]],
    analyzer: { joinRadius: 0, ignorePortrait: true },
  }, 'p13');
  return { ...h, id: 'heroi-laser', name: 'EDSON', mirror: false }; // olha para a direita, como antes (a briga depende disso)
}

/**
 * Gabriel (cápsula 12, heroi-30, 8 quadros, sem retrato): jaqueta preta e óculos, desenhado olhando para a direita
 * (plataforma de origem p14 à esquerda, mirror: false = vira na cápsula 12, do lado direito, de frente para o centro).
 * Linha 1: 0 parado com as mãos no bolso, 1 tira a mão, 2–3 leva a mão à cabeça, 4–5 coça a cabeça, 6 baixa a mão, 7 mãos no bolso.
 * Linha 2: 8–15 vira o gigante verde (8 normal, 9 punhos fechados, 10–13 rasga a roupa e grita, 14–15 verde).
 * Linha 3: 16–23 forma verde (16 parado, 17 guarda, 18–19 agacha e soca o chão, 20–21 grita com energia, 22 guarda, 23 parado).
 * Folha montada por: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-30.png scripts/heroi-30-poses-original.png
 *   scripts/heroi-30-transformacao-original.png scripts/heroi-30-verde-original.png
 * Ciclo, contado desde que o programa abriu (sempre começa humano): 1 min humano (3 s parado respirando + coça a cabeça);
 * se transforma; 5 min verde (3 s parado respirando + golpes, em ciclos); destransforma e recomeça.
 * A briga com o Edson só acontece enquanto ele está verde, com a folha heroi-31 (briga.ts).
 */
export function hulkHero(): HeroConfig {
  const h = hero(0, {
    sheet: 'heroi-30', platform: 'p14', mode: 'loop', idle: [0], pingpong: false,
    action: [1, 2, 3, 4, 5, 4, 5, 4, 5, 6, 3, 2, 1, 7], speed: 0.7, idleHold: 3, breathe: 2.5,
    form: {
      human: 60, into: [8, 9, 10, 11, 12, 13, 13, 14, 15], seconds: 300,
      idle: 16, action: [17, 18, 19, 19, 18, 20, 21, 20, 21, 22, 23, 17], back: [15, 14, 12, 11, 10, 9, 8],
    },
    analyzer: { joinRadius: 0, ignorePortrait: true },
  }, 'p14');
  return { ...h, id: 'heroi-verde', name: 'HERÓI 12', mirror: false };
}

/** Herói 13: mercenário de vermelho no lado direito do disco, virado para o centro. Poses: 0–2 parado; 3–4 guarda, 5 coração, 6 espadas, 7 tiro, 8 deitado, 9 vitória. */
export function mercenarioHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-14', platform: 'p15', mode: 'poses', idle: [0, 1, 2, 3, 4], action: [5, 6, 7, 8, 9] }, 'p15');
  return { ...h, id: 'heroi-mercenario', name: 'HERÓI 13' };
}

/** Herói 14: traje preto e roxo, na frente à esquerda. Poses: 0–3 parado; 4 agachado, 5 corrida, 6 garras no chão, 7 braços cruzados com aura, 8 golpe de garra. */
export function panteraHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-15', platform: 'p16', mode: 'poses', idle: [0, 1, 2, 3], action: [4, 5, 6, 7, 8] }, 'p16');
  return { ...h, id: 'heroi-pantera', name: 'HERÓI 14', mirror: false };
}

/** Cláudia (cápsula 15): camisa azul-clara e calça preta (heroi-37, sem retrato, olha para a direita). 0 parada,
 * 1 ergue a mão, 2 leva a mão ao cabelo, 3–6 joga o cabelo para trás, 7 parada com o cabelo atrás do ombro.
 * Linha 2: 8–15 vira a gigante verde (8 normal, 9 punhos fechados, 10–13 rasga a roupa, 14 grita, 15 verde parada).
 * Linha 3: 16–23 corrida da gigante verde (ampliada 1,5x para ela ficar da altura do quadro 15 enquanto corre).
 * Linha 4: 24–31 socos (24–26 guarda, 27 soco com rastro verde, 28 recolhe, 29–30 guarda, 31 gancho com rastro e grito),
 *   ampliados 1,64x pelo mesmo critério.
 * Folha montada com: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-37.png
 *   scripts/heroi-37-poses-original.png scripts/heroi-37-transformacao-original.png scripts/heroi-37-corrida-original.png@1.5
 *   scripts/heroi-37-socos-original.png@1.64
 * Fica 30 s normal (3 s parada respirando e mexe no cabelo), se transforma, fica 1 min 10 s verde (parada respirando, reveza corrida e socos)
 * e volta ao normal, em loop. */
export function estrelaHero(): HeroConfig {
  const h = hero(0, {
    sheet: 'heroi-37', platform: 'p17', mode: 'loop', idle: [0], pingpong: false,
    action: [1, 2, 3, 4, 5, 6, 6, 6, 7, 7], speed: 0.7, idleHold: 3, breathe: 2.5,
    form: {
      human: 30, into: [8, 9, 10, 11, 12, 13, 13, 14, 14, 15], seconds: 70,
      idle: 15, action: [16, 17, 18, 19, 20, 21, 22, 23, 18, 19, 20, 21, 22, 23, 17, 16], back: [13, 12, 11, 10, 9, 8],
      extraActions: [[24, 25, 26, 27, 27, 28, 29, 30, 31, 31, 29, 24]],
    },
    analyzer: { joinRadius: 0, ignorePortrait: true },
  }, 'p17');
  // o layout das cápsulas espelha em relação à plataforma p17 (à direita): true aqui = olhando para a direita na cápsula 15
  return { ...h, id: 'heroi-estrela', name: 'CLAUDIA', mirror: true };
}

/** Herói 16: traje branco com bastões elétricos, nível médio à esquerda. Poses: 0–2 parado; 3–4 corrida, 5 bastões, 6 giro, 7 salto, 8 pouso, 9 bastões no alto. */
export function bastoesHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-17', platform: 'p18', mode: 'poses', idle: [0, 1, 2], action: [3, 4, 5, 6, 7, 8, 9] }, 'p18');
  return { ...h, id: 'heroi-bastoes', name: 'HERÓI 16', mirror: false };
}

/** Herói 17: armadura dourada com manopla, nível médio à direita, virado para o centro. 0–2 parado; 3–4 guarda, 5 grito, 6 corrida, 7 soco no chão, 8 manopla brilhando, 9 estalo. */
export function manoplaHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-18', platform: 'p19', mode: 'poses', idle: [0, 1, 2], action: [3, 4, 5, 6, 7, 8, 9] }, 'p19');
  return { ...h, id: 'heroi-manopla', name: 'HERÓI 17' };
}

/**
 * Rarysson (cápsula 19): arqueiro de colete roxo e óculos roxos (heroi-32), desenhado olhando para a direita.
 * 0 parado com o arco na mão, 1 ergue o arco, 2 pega a flecha na aljava, 3 encaixa a flecha, 4 levanta o arco,
 * 5 corda puxada mirando, 6 solta a flecha, 7 braço estendido depois do disparo.
 * Linhas 2–3: 8 em guarda, 9 puxa a corda, 10–11 flecha de energia verde carregando, 12 dispara três flechas,
 * 13–14 as flechas voando, 15 arco abaixado com faíscas.
 * Folha montada por: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-32.png scripts/heroi-32-poses-original.png
 *   scripts/heroi-32-energia-ajustada.png --por-linha=4 (na ajustada, as flechas soltas do 7º quadro ficam 30 px mais perto do arco)
 * Fica 3 s parado no quadro 0 respirando; depois reveza: arma, mira e dispara / flecha de energia tripla.
 * rev 48: redesenhado com o rosto do Rarysson (heroi-38): cabeça menor, sem óculos, cabelo ondulado e barba rala,
 *   mesmas 16 poses na mesma ordem. Fundo preto recortado para transparente (borda ligada ao fundo + vãos do arco).
 * rev 49: quadro 8 = quadro 0 de olhos fechados (pisca sozinho parado); as poses da flecha de energia viraram 9–16.
 *   keepWide: com o quadro a mais o analisador partia em dois as poses largas da flecha tripla.
 */
export function arqueiroHero(): HeroConfig {
  const h = hero(0, {
    sheet: 'heroi-38', platform: 'p20', mode: 'loop', idle: [0], pingpong: false,
    action: [1, 2, 3, 4, 5, 5, 5, 5, 6, 6, 7, 7, 1, 0],
    speed: 0.8, idleHold: 3, breathe: 1.2,
    extraActions: [[1, 9, 10, 11, 12, 12, 12, 13, 14, 15, 16, 16, 9, 1, 0]],
    blink: { 0: 8 },
    analyzer: { joinRadius: 1, ignorePortrait: true, keepWide: true },
  }, 'p20');
  return { ...h, id: 'heroi-arqueiro', name: 'RARYSSON', mirror: false };
}

/** Vinicius (cápsula 20): uniforme preto e vermelho com cauda. 0–1 parado, 2 guarda, 3–4 andar/correr, 5 fumaça, 6 soco, 7 salto, 8 pouso, 9 vitória;
 * 10–17 some num redemoinho de fumaça roxa (folha montada por scripts/montar-heroi-24.py). Na ação some e volta. */
export function noturnoHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-24', platform: 'p20', mode: 'loop', idle: [0, 1, 0, 2], action: [10, 11, 12, 13, 14, 15, 16, 17, 17, 17, 16, 15, 14, 13, 12, 11, 10, 9, 9], speed: 0.7, actionEvery: 13 }, 'p20');
  return { ...h, id: 'heroi-noturno', name: 'VINICIUS', mirror: false };
}

/** Herói 18: traje vermelho e preto, canto esquerdo do mezanino. 0–2 parado; 3–4 guarda, 5 capacete na mão, 6 corrida, 7 montado na formiga, 8 encolhendo. */
export function formigaHero(): HeroConfig {
  const h = hero(0, { sheet: 'heroi-19', platform: 'p20', mode: 'poses', idle: [0, 1, 2], action: [3, 4, 5, 6, 7, 8] }, 'p20');
  return { ...h, id: 'heroi-formiga', name: 'HERÓI 18', mirror: false };
}

/**
 * Fundo Syslae (09/12): 18 cápsulas numeradas + disco central. Pés no anel de cada cápsula (px do fundo 1672×941).
 * O número já está na placa da cápsula, então o nome some.
 */
// fundo v3 (09/12): 20 cápsulas, fileira de baixo com 4 de cada lado (13–16 à esquerda, 17–20 à direita)
const POD_XY: [number, number][] = [
  [167, 321], [291, 321], [415, 321], [1257, 321], [1381, 321], [1505, 321],
  [172, 675], [298, 675], [425, 675], [1249, 675], [1376, 675], [1502, 675],
  [152, 838], [266, 838], [379, 838], [492, 838], [1184, 838], [1297, 838], [1411, 838], [1524, 838],
];
export const POD_OF: Record<string, number> = {
  'heroi-1': 1, 'heroi-2': 2, 'heroi-3': 3, 'heroi-4': 4, 'heroi-5': 5, 'heroi-6': 6, 'heroi-7': 7, 'heroi-8': 8, 'heroi-9': 9, 'heroi-10': 10,
  'heroi-laser': 11, 'heroi-verde': 12, 'heroi-mercenario': 13, 'heroi-pantera': 14, 'heroi-estrela': 15, 'heroi-bastoes': 16, 'heroi-manopla': 17, 'heroi-formiga': 18, 'heroi-arqueiro': 19, 'heroi-noturno': 20,
};
export const POD_HEIGHT = 0.1;

/** pés e altura do herói na cápsula n (1–20) */
export function podPlace(n: number): { x: number; y: number; height: number } {
  const [bx, by] = POD_XY[Math.min(POD_XY.length, Math.max(1, n)) - 1];
  return { x: +(bx / 1672).toFixed(4), y: +(by / 941).toFixed(4), height: n > 12 ? 0.11 : POD_HEIGHT };
}

/** Quem está em cada cápsula (01–18), lista passada em 09/12. */
export const POD_NAMES = ['CARLOS', 'JEFFERSON', 'RAMON', 'ALBERIS', 'FABRICIO', 'MATHEUS', 'ARIEL', 'DENIS', 'DIEGO', 'HUDSON', 'EDSON', 'GABRIEL', 'MONNUERY', 'PAULO', 'CLAUDIA', '', 'EDUARDO', 'FABIO', 'RARYSSON', 'VINICIUS'];

/** Quem saiu da empresa: o herói some e a cápsula fica vazia (Gloria, cápsula 16, saiu em 10/12). */
const SAIRAM = new Set(['heroi-bastoes']);
const tirar = (h: HeroConfig): HeroConfig => ({ ...h, visible: false, name: '' });

/** Nome da pessoa acima da cabeça de cada herói das cápsulas. */
export function applyPodNames(heroes: HeroConfig[]): HeroConfig[] {
  return heroes.map((h) => {
    if (SAIRAM.has(h.id)) return tirar(h);
    const n = POD_OF[h.id];
    return n ? { ...h, name: POD_NAMES[n - 1], namePosition: 'above' } : h;
  });
}

/** Põe cada herói na cápsula do seu número, virado para o centro (respeitando quem já vinha espelhado ao contrário). */
export function applyPodLayout(heroes: HeroConfig[]): HeroConfig[] {
  return heroes.map((h) => {
    if (SAIRAM.has(h.id)) return tirar(h);
    if (h.id === 'lider') return { ...h, x: +(745 / 1672).toFixed(4), y: +(815 / 941).toFixed(4), height: 0.14, mirror: false };
    const n = POD_OF[h.id];
    if (!n) return h.sheet ? h : { ...h, visible: false };
    const [bx, by] = POD_XY[n - 1];
    const x = +(bx / 1672).toFixed(4);
    const flipped = h.mirror !== h.x > 0.5; // sprite desenhado olhando para a esquerda
    return { ...h, x, y: +(by / 941).toFixed(4), height: n > 12 ? 0.11 : POD_HEIGHT, mirror: x > 0.5 !== flipped, name: POD_NAMES[n - 1], namePosition: 'above' };
  });
}

export function defaultConfig(): AppConfig {
  const heroes: HeroConfig[] = PRESETS.map((p, i) => hero(i, p, p.platform));
  EMPTY_PLATFORMS.forEach((pid, k) => heroes.push(hero(PRESETS.length + k, null, pid)));
  heroes.push(leaderHero(), laserHero(), hulkHero(), mercenarioHero(), panteraHero(), estrelaHero(), bastoesHero(), manoplaHero(), formigaHero(), arqueiroHero(), noturnoHero());
  const laidOut = applyPodLayout(heroes);
  return {
    version: 1,
    rev: CONFIG_REV,
    timeZone: 'America/Fortaleza',
    schedule: [dayOff(), workday('18:00'), workday('18:00'), workday('18:00'), workday('18:00'), workday('17:00'), dayOff()],
    labels: {
      before: 'TEMPO PARA INICIAR A MISSÃO',
      morning: 'TEMPO PARA O ALMOÇO',
      lunch: 'INTERVALO DOS HERÓIS',
      afternoon: 'TEMPO PARA FINALIZAR A MISSÃO',
      after: 'MISSÃO CUMPRIDA',
      off: 'HERÓIS EM DESCANSO',
    },
    heroes: laidOut,
    events: DEFAULT_EVENTS.map((e) => ({ ...e, days: [...e.days] })),
    videowall: { cols: 2, rows: 2, bezelX: 0, bezelY: 0, safeMargin: 24, safeMarginX: 72, fit: 'contain', showGuides: false },
    animationSpeed: 1,
    particleIntensity: 1,
    scanlines: true,
    finalStretchMin: 10,
    dailyReload: '04:00',
  };
}
