import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { defaultConfig } from '../src/config/defaults';
import { animate, heroSeed } from '../src/core/animator';
import { analyzeSheet, buildAtlas } from '../src/core/spriteAnalyzer';
import { avoidSeams, computeWallLayout } from '../src/core/videowall';

const load = (f: string) => {
  const png = PNG.sync.read(fs.readFileSync(path.resolve('src/assets/sprites', f)));
  return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
};

describe('sprite analyzer on the supplied sheets', () => {
  const expected: Record<string, [number, boolean]> = {
    'heroi-01.png': [10, true],
    'heroi-02.png': [10, true],
    'heroi-03.png': [10, true],
    'heroi-04.png': [4, false],
    'heroi-05.png': [10, true],
    'heroi-06.png': [10, true],
    'heroi-07.png': [8, true],
    'heroi-08.png': [4, false],
  };
  for (const [file, [frames, portrait]] of Object.entries(expected)) {
    it(`${file}: ${frames} frames, portrait=${portrait}`, () => {
      const an = analyzeSheet(load(file));
      expect(an.frames).toHaveLength(frames);
      expect(!!an.portrait).toBe(portrait);
      expect(an.rows).toBe(2);
      // frames are ordered row by row, left to right
      for (let i = 1; i < an.frames.length; i++) {
        const a = an.frames[i - 1], b = an.frames[i];
        expect(a.row < b.row || (a.row === b.row && a.x < b.x)).toBe(true);
      }
      const atlas = buildAtlas(an);
      expect(atlas.frames).toHaveLength(frames);
      expect(atlas.cellH).toBeGreaterThan(300);
    });
  }

  it('removes a flat white background when the sheet has no transparency', () => {
    const w = 120, h = 60, data = new Uint8ClampedArray(w * h * 4).fill(255);
    const box = (x0: number) => {
      for (let y = 10; y < 50; y++) for (let x = x0; x < x0 + 20; x++) {
        const i = (y * w + x) * 4;
        data[i] = 200; data[i + 1] = 30; data[i + 2] = 30; data[i + 3] = 255;
      }
    };
    box(10); box(50); box(90);
    const an = analyzeSheet({ width: w, height: h, data });
    expect(an.backgroundRemoved).toBe(true);
    expect(an.frames).toHaveLength(3);
    expect(an.cleaned.data[3]).toBe(0);
  });
});

describe('animator', () => {
  const cfg = defaultConfig();
  const base = { globalSpeed: 1, working: true, celebrate: null, frameCount: 10 };
  it('is deterministic (all videowall copies show the same frame)', () => {
    const h = cfg.heroes[3];
    const s = heroSeed(h);
    for (const t of [0, 1.3, 77.7, 12345.6]) expect(animate(h, s, { ...base, t })).toEqual(animate(h, s, { ...base, t }));
  });
  it('only uses frames from the configured lists', () => {
    const h = cfg.heroes[0];
    const s = heroSeed(h);
    const allowed = new Set([...h.idle, ...h.action]);
    for (let t = 0; t < 600; t += 0.37) expect(allowed.has(animate(h, s, { ...base, t }).frame)).toBe(true);
  });
  it('plays power moves from time to time', () => {
    const h = cfg.heroes[3];
    const s = heroSeed(h);
    let powering = 0;
    for (let t = 0; t < 300; t += 0.25) if (animate(h, s, { ...base, t }).powering) powering++;
    expect(powering).toBeGreaterThan(10);
    expect(powering).toBeLessThan(600);
  });
  it('different heroes are out of sync', () => {
    const [a, b] = [cfg.heroes[3], cfg.heroes[4]];
    let same = 0;
    for (let t = 0; t < 30; t += 0.1) if (animate(a, heroSeed(a), { ...base, t }).frame === animate(b, heroSeed(b), { ...base, t }).frame) same++;
    expect(same).toBeLessThan(200);
  });
  it('celebrates during events', () => {
    const h = cfg.heroes[4];
    const st = animate(h, heroSeed(h), { ...base, t: 100, celebrate: 1.2 });
    expect(st.powering).toBe(true);
  });
});

describe('videowall', () => {
  const vw = defaultConfig().videowall;
  it('maps 3840×2160 exactly with no bezel', () => {
    const l = computeWallLayout(3840, 2160, 3840, 2160, vw);
    expect(l.scale).toBe(1);
    expect(l.tiles).toHaveLength(1);
    expect(l.seamsX[0].center).toBe(1920);
    expect(l.seamsY[0].center).toBe(1080);
  });
  it('splits into 4 tiles and hides the bezel strip', () => {
    const l = computeWallLayout(3840, 2160, 3840, 2160, { ...vw, bezelX: 40, bezelY: 40 });
    expect(l.tiles).toHaveLength(4);
    expect(l.tiles[1]).toMatchObject({ x: 1920, vx: 1960 });
    expect(l.tiles[3]).toMatchObject({ y: 1080, vy: 1120 });
    expect(l.seamsX[0].center).toBeCloseTo(1920, 0);
    expect(l.seamsX[0].half).toBeGreaterThan(20);
  });
  it('adapts to smaller resolutions', () => {
    const l = computeWallLayout(1920, 1080, 3840, 2160, vw);
    expect(l.scale).toBe(0.5);
    const l2 = computeWallLayout(1920, 1200, 3840, 2160, vw);
    expect(l2.sceneY).toBeGreaterThan(0); // letterbox
  });
  it('moves text out of seam bands', () => {
    const seams = [{ center: 1920, half: 30 }];
    const x = avoidSeams(1850, 200, seams);
    expect(x + 200 <= 1890 || x >= 1950).toBe(true);
    expect(avoidSeams(100, 200, seams)).toBe(100);
  });
});

import { lines } from '../src/components/EventOverlay';
describe('event titles', () => {
  it('never leaves a lone word on a line when it can be avoided', () => {
    for (const t of ['FINAL DE SEMANA DESBLOQUEADO', 'HORA DE RECARREGAR AS ENERGIAS', 'HERÓIS DE VOLTA À AÇÃO', 'MISSÃO CUMPRIDA', 'RETA FINAL']) {
      for (const l of lines(t)) expect(l.split(' ').length).toBeGreaterThan(1);
    }
  });
});
