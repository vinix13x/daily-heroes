import type { EventStyle } from '../config/types';
import { mulberry32 } from './rng';

/**
 * Pixel particles for the special events. Every particle position is a closed-form
 * function of (event seed, elapsed time), so all screen copies draw exactly the same frame
 * and a page reload in the middle of an event continues seamlessly.
 */

export interface FxPreset {
  palette: string[];
  fireworks: number; // bursts per second
  confetti: number; // pieces
  sparks: number; // rising sparks
  ring: boolean;
  streaks: number;
}

export function presetFor(style: EventStyle, color: string): FxPreset {
  switch (style) {
    case 'start':
      return { palette: ['#5ff7ff', '#a8ffef', '#3dff9a', '#ffffff', '#2fa8ff'], fireworks: 1.2, confetti: 0, sparks: 110, ring: true, streaks: 0 };
    case 'daily':
      return { palette: ['#3dff9a', '#5ff7ff', '#ffffff', '#b06bff', '#ffd23f'], fireworks: 0.8, confetti: 50, sparks: 90, ring: true, streaks: 14 };
    case 'lunch':
      return { palette: ['#ffe14d', '#9dff5c', '#ffb02e', '#ffffff'], fireworks: 0.4, confetti: 70, sparks: 140, ring: true, streaks: 0 };
    case 'return':
      return { palette: ['#ff7a2f', '#ffd23f', '#ff3b3b', '#ffffff', '#5ff7ff'], fireworks: 1, confetti: 0, sparks: 60, ring: true, streaks: 26 };
    case 'final':
      return { palette: ['#ff3b3b', '#ff9f1c', '#ffe14d', '#ffffff'], fireworks: 0.5, confetti: 0, sparks: 120, ring: true, streaks: 18 };
    case 'done':
      return { palette: ['#ffd23f', '#ffffff', '#5ff7ff', '#ff9f1c', '#3dff9a'], fireworks: 2.2, confetti: 160, sparks: 40, ring: true, streaks: 0 };
    case 'kickoff':
      return { palette: ['#ff3b6b', '#ffd23f', '#3dff9a', '#5ff7ff', '#b06bff', '#ffffff', '#ff9f1c', '#ff4fd8'], fireworks: 5, confetti: 420, sparks: 180, ring: true, streaks: 30 };
    case 'weekend':
      return { palette: ['#ff3b6b', '#ffd23f', '#3dff9a', '#5ff7ff', '#b06bff', '#ffffff', '#ff9f1c'], fireworks: 3, confetti: 240, sparks: 60, ring: true, streaks: 0 };
    default:
      return { palette: [color || '#ffd23f', '#ffffff', '#5ff7ff', '#ff3b6b'], fireworks: 1.6, confetti: 140, sparks: 40, ring: true, streaks: 0 };
  }
}

const TAU = Math.PI * 2;

function px(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
}

/**
 * Draws one frame. `t` = seconds since the event started, `dur` = total seconds.
 * The canvas is low resolution on purpose (big chunky pixels when scaled up).
 */
export function drawEventFx(ctx: CanvasRenderingContext2D, w: number, h: number, p: FxPreset, seed: number, t: number, dur: number, intensity: number) {
  ctx.clearRect(0, 0, w, h);
  if (intensity <= 0) return;
  const fadeOut = Math.min(1, Math.max(0, (dur - t) / 1.5));
  const k = Math.max(0, intensity);
  const unit = Math.max(2, Math.round(h / 240)); // pixel size
  ctx.globalAlpha = 1;

  // shockwave ring from the clock
  if (p.ring && t < 1.4) {
    const r = mulberry32(seed ^ 0x51);
    for (let wave = 0; wave < 2; wave++) {
      const a = t - wave * 0.25;
      if (a < 0) continue;
      const rad = a * w * 0.55;
      const n = Math.floor(90 * Math.min(1.5, k));
      ctx.globalAlpha = Math.max(0, 1 - a / 1.15) * fadeOut;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU + r() * 0.03;
        ctx.fillStyle = p.palette[i % p.palette.length];
        px(ctx, w / 2 + Math.cos(ang) * rad, h * 0.44 + Math.sin(ang) * rad * 0.56, unit * 2);
      }
    }
  }

  // fireworks
  if (p.fireworks > 0) {
    const interval = 1 / (p.fireworks * Math.max(0.3, k));
    const count = Math.ceil(dur / interval) + 1;
    for (let b = 0; b < count; b++) {
      const r = mulberry32(seed + b * 7919);
      const tb = 0.35 + b * interval + r() * interval * 0.6;
      const ox = w * (0.12 + r() * 0.76);
      const oy = h * (0.12 + r() * 0.38);
      const col = p.palette[Math.floor(r() * p.palette.length)];
      const col2 = p.palette[Math.floor(r() * p.palette.length)];
      const age = t - tb;
      if (age < -0.5 || age > 1.9) continue;
      if (age < 0) {
        // rocket going up
        const q = 1 + age / 0.5;
        ctx.globalAlpha = fadeOut;
        ctx.fillStyle = '#fff6c8';
        const ry = h + (oy - h) * q;
        for (let j = 0; j < 4; j++) px(ctx, ox, ry + j * unit * 1.5, unit);
        continue;
      }
      const parts = 34;
      const speed = w * (0.14 + r() * 0.08);
      const drag = 2.4;
      const g = h * 0.28;
      const life = 1.9;
      ctx.globalAlpha = Math.max(0, 1 - age / life) * fadeOut;
      for (let i = 0; i < parts; i++) {
        const ang = (i / parts) * TAU + r() * 0.2;
        const sp = speed * (0.7 + r() * 0.3);
        const d = (sp * (1 - Math.exp(-drag * age))) / drag;
        const x = ox + Math.cos(ang) * d;
        const y = oy + Math.sin(ang) * d + 0.5 * g * age * age;
        if (age > 1.2 && ((i + Math.floor(age * 20)) & 1)) continue; // crackle
        ctx.fillStyle = i & 1 ? col : col2;
        px(ctx, x, y, unit * (age < 0.15 ? 2 : 1.5));
      }
    }
  }

  // confetti
  if (p.confetti > 0) {
    const n = Math.floor(p.confetti * k);
    const r = mulberry32(seed ^ 0xc0ffee);
    for (let i = 0; i < n; i++) {
      const x0 = r() * w, delay = r() * Math.max(1, dur - 3), vy = h * (0.12 + r() * 0.12);
      const sway = 4 + r() * 10, freq = 1 + r() * 2.5, spin = 4 + r() * 8;
      const col = p.palette[Math.floor(r() * p.palette.length)];
      const a = t - delay;
      if (a < 0) continue;
      const y = -10 + a * vy;
      if (y > h + 10) continue;
      const x = x0 + Math.sin(a * freq + i) * sway;
      const flip = Math.abs(Math.sin(a * spin));
      ctx.globalAlpha = fadeOut;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(unit * 2 * flip)), unit * 2);
    }
  }

  // rising sparks / energy
  if (p.sparks > 0) {
    const n = Math.floor(p.sparks * k);
    const r = mulberry32(seed ^ 0xbeef);
    for (let i = 0; i < n; i++) {
      const x0 = r() * w, delay = r() * Math.max(1, dur - 2), vy = h * (0.18 + r() * 0.25), life = 1.2 + r() * 1.6;
      const col = p.palette[Math.floor(r() * p.palette.length)];
      const a = t - delay;
      if (a < 0 || a > life) continue;
      const y = h - a * vy;
      const x = x0 + Math.sin(a * 6 + i) * unit * 2;
      ctx.globalAlpha = (1 - a / life) * fadeOut;
      ctx.fillStyle = col;
      px(ctx, x, y, unit * (i % 3 === 0 ? 2 : 1));
    }
  }

  // speed streaks
  if (p.streaks > 0) {
    const n = Math.floor(p.streaks * k);
    const r = mulberry32(seed ^ 0xfa57);
    for (let i = 0; i < n; i++) {
      const y = r() * h, delay = r() * Math.max(1, dur - 1), len = w * (0.05 + r() * 0.12), v = w * (1.2 + r() * 1.2);
      const dir = r() < 0.5 ? 1 : -1;
      const a = t - delay;
      if (a < 0) continue;
      const head = dir > 0 ? -len + a * v : w + len - a * v;
      if (head < -len * 2 || head > w + len * 2) continue;
      ctx.globalAlpha = 0.75 * fadeOut;
      ctx.fillStyle = p.palette[i % p.palette.length];
      ctx.fillRect(Math.round(dir > 0 ? head - len : head), Math.round(y), Math.round(len), unit);
    }
  }
  ctx.globalAlpha = 1;
}
