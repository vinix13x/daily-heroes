import type { HeroConfig } from '../config/types';
import { hashString, rand } from './rng';

export interface AnimInput {
  /** seconds (wall clock) */
  t: number;
  globalSpeed: number;
  /** working periods have more power moves */
  working: boolean;
  /** seconds since a celebration event started (null = no event) */
  celebrate: number | null;
  /** total frames available in the atlas (indices outside are ignored) */
  frameCount: number;
  /** seconds since the program started (forma alternativa); defaults to t */
  sinceStart?: number;
}

export interface AnimState {
  frame: number;
  powering: boolean;
  /** vertical hop, as a fraction of the character height (0 = on the ground) */
  hop: number;
  /** subtle breathing scale on Y */
  breath: number;
  /** horizontal offset, as a fraction of the character height, towards where the drawing faces (0 = on the feet) */
  dx?: number;
  /** teleporte: está na outra cápsula (HeroConfig.teleport) */
  away?: boolean;
  /** teleporte: sumido entre fechar um portal e abrir o outro */
  hidden?: boolean;
}

const BASE_FPS = 7;

function valid(list: number[], n: number): number[] {
  const out = list.filter((i) => Number.isInteger(i) && i >= 0 && i < n);
  return out;
}

function pingpong(seq: number[]): number[] {
  if (seq.length < 3) return seq;
  return [...seq, ...seq.slice(1, -1).reverse()];
}

/**
 * Linha do tempo da forma alternativa, em segundos desde que o programa abriu (o ciclo se repete):
 * humano até monsterStart - intoDur, transformação até monsterStart, forma até monsterEnd, volta até cycle.
 * Usa a velocidade do próprio herói, sem a variação aleatória, para a briga poder calcular a mesma coisa.
 */
export function formTimeline(h: HeroConfig): { fps: number; intoDur: number; monsterStart: number; monsterEnd: number; cycle: number } | null {
  const form = h.form;
  if (!form || !h.idleHold || form.seconds <= 0) return null;
  const fps = BASE_FPS * Math.max(0.05, h.speed);
  const intoDur = form.into.length / fps + 1.1;
  const monsterStart = Math.max(0, form.human) + intoDur;
  const monsterEnd = monsterStart + form.seconds;
  return { fps, intoDur, monsterStart, monsterEnd, cycle: monsterEnd + form.back.length / fps + 1.1 };
}

/** está na forma alternativa (já transformado, sem contar a transformação e a volta) neste instante? */
export function inForm(h: HeroConfig, sinceStart: number): boolean {
  const tl = formTimeline(h);
  if (!tl) return false;
  const u = sinceStart % tl.cycle;
  return u >= tl.monsterStart && u < tl.monsterEnd;
}

export function heroSeed(h: HeroConfig): number {
  return hashString(h.id + '|' + (h.sheet ? JSON.stringify(h.sheet) : ''));
}

/**
 * Animation state as a pure function of time. Each hero gets its own phase, speed
 * jitter and power-move schedule (derived from its id), so they never move in sync.
 */
export function animate(h: HeroConfig, seed: number, inp: AnimInput): AnimState {
  const st = animateBase(h, seed, inp);
  const fechado = h.blink?.[st.frame];
  if (fechado !== undefined && fechado < inp.frameCount && piscando(seed, inp.t)) return { ...st, frame: fechado };
  return st;
}

/**
 * Uma piscada (0,2 s) em momento sorteado a cada janela de ~2,6 s; em 1 de cada 4 janelas, duas seguidas.
 * 0,2 s para aparecer mesmo quando a TV roda a poucos quadros por segundo.
 */
function piscando(seed: number, t: number): boolean {
  const W = 2.6;
  const k = Math.floor(t / W);
  const into = t - k * W - rand(seed, 4000 + k) * (W - 0.8);
  if (into >= 0 && into < 0.2) return true;
  return rand(seed, 5000 + k) < 0.25 && into >= 0.38 && into < 0.56;
}

function animateBase(h: HeroConfig, seed: number, inp: AnimInput): AnimState {
  const n = Math.max(1, inp.frameCount);
  let idle = valid(h.idle, n);
  let action = valid(h.action, n);
  if (!idle.length && !action.length) idle = Array.from({ length: n }, (_, i) => i);
  if (!idle.length) idle = [action[0]];

  const speed = Math.max(0.05, h.speed * inp.globalSpeed);
  const jitter = 0.9 + rand(seed, 1) * 0.2;
  const fps = BASE_FPS * speed * jitter;
  const phase = rand(seed, 2) * 1000;
  const t = inp.t + phase;
  const breath = 1 + 0.009 * (h.breathe ?? 1) * Math.sin((inp.t / (2.8 + rand(seed, 3))) * Math.PI * 2 + phase);

  // ---- celebration: everyone powers up and hops, slightly staggered ----
  if (inp.celebrate !== null) {
    const ce = inp.celebrate - rand(seed, 4) * 0.8;
    const hopCycle = 0.62 / Math.min(2, Math.max(0.6, speed));
    const hop = ce > 0 && ce < 6 ? Math.abs(Math.sin((ce / hopCycle) * Math.PI)) * 0.09 * Math.max(0, 1 - ce / 6) : 0;
    const seq = action.length ? action : idle;
    if (h.mode === 'poses') {
      const k = Math.floor(Math.max(0, ce) / 1.4);
      return { frame: seq[Math.floor(rand(seed, 500 + k) * seq.length)], powering: true, hop, breath };
    }
    const i = Math.floor(Math.max(0, ce) * fps * 1.2);
    return { frame: pingpong(seq)[i % pingpong(seq).length], powering: true, hop, breath };
  }

  if (h.mode === 'leader') return leader(inp, breath, speed);

  const every = Math.max(4, h.actionEvery) / Math.max(0.3, Math.min(3, inp.globalSpeed));

  if (h.mode === 'poses') {
    // each pose is held for a few seconds; one in every few windows is a power pose
    const hold = (3.2 + rand(seed, 5) * 1.4) / Math.min(3, speed);
    const k = Math.floor(t / hold);
    const into = t - k * hold;
    const actionEveryK = Math.max(2, Math.round(every / hold));
    const isAction = action.length > 0 && hash2mod(seed, k, actionEveryK) && (inp.working || rand(seed, 900 + k) < 0.35);
    const list = isAction ? action : idle;
    let idx = Math.floor(rand(seed, 1000 + k) * list.length);
    // avoid showing the same pose twice in a row
    if (!isAction && list.length > 1) {
      const prev = Math.floor(rand(seed, 1000 + k - 1) * list.length);
      if (idx === prev) idx = (idx + 1) % list.length;
    }
    // a small hop when switching pose (feels like a game character)
    const hop = into < 0.22 ? Math.sin((into / 0.22) * Math.PI) * 0.025 : 0;
    return { frame: list[idx], powering: isAction && into > 0.15, hop, breath };
  }

  // ---- loop mode ----
  const idleSeq = h.pingpong ? pingpong(idle) : idle;
  if (h.idleHold && action.length) {
    // parado (respirando) por idleHold segundos, depois uma ação inteira (revezando entre `action` e `extraActions`),
    // segurando o último quadro um instante
    const hold = h.idleHold;
    const seqs = [action, ...(h.extraActions ?? []).map((s) => valid(s, n)).filter((s) => s.length)];
    // ciclos de [parado + sequência], revezando as sequências
    const cycleOf = (list: number[][], f: number, u: number): { into: number; seq: number[]; dur: number } => {
      const durs = list.map((s) => hold + s.length / f + 1.1);
      let into = u % durs.reduce((a, d) => a + d, 0);
      let k = 0;
      while (k < durs.length - 1 && into >= durs[k]) into -= durs[k++];
      return { into, seq: list[k], dur: durs[k] };
    };

    // forma alternativa (Gabriel): linha do tempo própria, contada desde que o programa abriu
    const form = h.form;
    const tl = formTimeline(h);
    if (form && tl) {
      const f = tl.fps;
      const u = (inp.sinceStart ?? inp.t) % tl.cycle;
      const at = (seq: number[], into: number): AnimState => {
        const i = Math.min(seq.length - 1, Math.floor(into * f));
        return { frame: seq[i], powering: true, hop: h.lift?.[seq[i]] ?? 0, dx: h.shift?.[seq[i]] ?? 0, breath };
      };
      const still = (frame: number): AnimState => ({ frame, powering: false, hop: 0, breath });
      if (u < tl.monsterStart - tl.intoDur) {
        // humano: parado respirando + movimentos normais; no fim, se não dá tempo de um movimento inteiro, fica parado
        const c = cycleOf(seqs, f, u);
        const left = tl.monsterStart - tl.intoDur - u;
        if (c.into < hold || left < c.dur - c.into) return still(idle[0]);
        return at(c.seq, c.into - hold);
      }
      if (u < tl.monsterStart) return at(valid(form.into, n), u - (tl.monsterStart - tl.intoDur));
      if (u < tl.monsterEnd) {
        const mIdle = form.idle < n ? form.idle : idle[0];
        // reveza as ações da forma (action e, se houver, extraActions), cada uma com o seu tempo parado antes
        const fActs = [form.action, ...(form.extraActions ?? [])].map((s) => valid(s, n)).filter((s) => s.length);
        if (!fActs.length) return still(mIdle);
        const durs = fActs.map((s) => hold + s.length / f + 1.1);
        const round = durs.reduce((a, d) => a + d, 0);
        const m = u - tl.monsterStart;
        let start = Math.floor(m / round) * round;
        let k = 0;
        while (start + durs[k] <= m) start += durs[k++];
        const v = m - start;
        // o último ciclo que não cabe inteiro fica parado
        if (v < hold || start + durs[k] > tl.monsterEnd - tl.monsterStart) return still(mIdle);
        return at(fActs[k], v - hold);
      }
      return at(valid(form.back, n), u - tl.monsterEnd);
    }

    // teleporte (Alberis): cada estadia = sumido + sai do portal + todas as ações (a última entra no portal); depois troca
    // de cápsula. Quando o portal fecha (fim da última ação) ele some de vez e o outro portal abre GONE s depois.
    let u = t;
    let away: boolean | undefined;
    const exit = h.teleport ? valid(h.teleport.exit, n) : [];
    if (exit.length) {
      const GONE = 2;
      const exitDur = exit.length / fps + 0.4;
      const gap = GONE - 1.1; // o resto do sumiço é o fim (segurar o último quadro) da ação do portal, que fica escondido
      const stint = gap + exitDur + seqs.reduce((a, s) => a + hold + s.length / fps + 1.1, 0);
      const k = Math.floor(t / stint);
      u = t - k * stint;
      away = k % 2 === 1;
      if (u < gap) return { frame: idle[0], powering: false, hop: 0, breath, away, hidden: true };
      u -= gap;
      if (u < exitDur) {
        const f = exit[Math.min(exit.length - 1, Math.floor(u * fps))];
        return { frame: f, powering: true, hop: h.lift?.[f] ?? 0, dx: h.shift?.[f] ?? 0, breath, away };
      }
      u -= exitDur;
      const c = cycleOf(seqs, fps, u);
      if (c.seq === seqs[seqs.length - 1] && c.into >= hold + c.seq.length / fps) {
        return { frame: idle[0], powering: false, hop: 0, breath, away, hidden: true };
      }
    }
    const c = cycleOf(seqs, fps, u);
    if (c.into < hold) return { frame: idle[0], powering: false, hop: 0, breath, away };
    const i = Math.min(c.seq.length - 1, Math.floor((c.into - hold) * fps));
    return { frame: c.seq[i], powering: true, hop: h.lift?.[c.seq[i]] ?? 0, dx: h.shift?.[c.seq[i]] ?? 0, breath, away };
  }
  if (action.length) {
    const period = every * (0.85 + rand(seed, 6) * 0.3);
    const k = Math.floor(t / period);
    // com extraActions, cada janela usa uma sequência, em rodízio
    const seqs = [action, ...(h.extraActions ?? []).map((s) => valid(s, n)).filter((s) => s.length)];
    const seq = seqs[k % seqs.length];
    const actionLen = seq.length / fps;
    const holdLast = 1.1;
    const dur = actionLen + holdLast;
    const startOff = rand(seed, 2000 + k) * Math.max(0, period - dur - 0.5);
    const into = t - k * period - startOff;
    const enabled = inp.working || rand(seed, 3000 + k) < 0.35;
    if (enabled && into >= 0 && into < dur) {
      const i = Math.min(seq.length - 1, Math.floor(into * fps));
      return { frame: seq[i], powering: true, hop: 0, breath };
    }
  }
  const i = Math.floor(t * fps) % idleSeq.length;
  return { frame: idleSeq[i], powering: false, hop: 0, breath };
}

/** true for exactly one of every `m` consecutive windows (position chosen per block). */
function hash2mod(seed: number, k: number, m: number): boolean {
  const block = Math.floor(k / m);
  const pick = Math.floor(rand(seed, 7000 + block) * m);
  return k - block * m === pick;
}

// [quadro, segundos, postura de comando]: varre a equipe da esquerda para a direita,
// encara de frente, baixa a cabeça como quem dá a ordem e fecha os olhos, confiante.
const LEADER_CYCLE: [number, number, boolean][] = [
  [0, 2.6, false],
  [5, 1.8, false],
  [6, 1.6, false],
  [5, 1.0, false],
  [0, 1.4, false],
  [1, 1.8, false],
  [2, 1.6, false],
  [1, 1.0, false],
  [0, 1.8, false],
  [3, 2.4, true],
  [0, 1.2, false],
  [4, 2.0, false],
];
const LEADER_LEN = LEADER_CYCLE.reduce((a, c) => a + c[1], 0);

function leader(inp: AnimInput, breath: number, speed: number): AnimState {
  const n = Math.max(1, inp.frameCount);
  const ok = (f: number) => (f < n ? f : 0);
  if (inp.celebrate !== null) {
    // em festa: encara a equipe, postura de comando e um salto de vitória
    const ce = Math.max(0, inp.celebrate);
    const hop = ce < 3 ? Math.abs(Math.sin(ce * Math.PI * 1.6)) * 0.06 * (1 - ce / 3) : 0;
    return { frame: ok(ce < 3 ? 3 : 0), powering: true, hop, breath: 1 + (breath - 1) * 2 };
  }
  const t = (inp.t * Math.min(2, speed)) % LEADER_LEN;
  let acc = 0;
  for (const [f, d, power] of LEADER_CYCLE) {
    if (t < acc + d) {
      const into = t - acc;
      const hop = power && into < 0.3 ? Math.sin((into / 0.3) * Math.PI) * 0.03 : 0;
      return { frame: ok(f), powering: power, hop, breath: 1 + (breath - 1) * 2 };
    }
    acc += d;
  }
  return { frame: 0, powering: false, hop: 0, breath };
}
