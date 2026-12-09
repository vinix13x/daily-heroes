// Renders the built page in headless Chrome at 3840×2160 for several simulated times.
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
const out = process.argv[2] ?? 'screens';
fs.mkdirSync(out, { recursive: true });
const file = 'file://' + path.resolve('dist/index.html');
const shots = (process.argv[3] ?? '').split(',').filter(Boolean);
const cases = shots.length ? shots.map((s) => s.split('=')) : [
  ['manha', '2026-12-08T10:15:42'],
  ['almoco', '2026-12-08T12:20:00'],
  ['reta-final', '2026-12-08T17:52:10'],
  ['evento-inicio', '2026-12-08T07:59:58'],
  ['fim-semana', '2026-12-12T10:00:00'],
];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
const errors = [];
for (const [name, t] of cases) {
  const page = await browser.newPage({ viewport: { width: 3840, height: 2160 } });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(`${file}?t=${t}${process.env.EXTRA ?? ''}`);
  await page.waitForFunction(() => document.querySelectorAll('.tile .hero-sprite').length >= 8, null, { timeout: 60000 });
  await page.waitForTimeout(Number(process.env.WAIT ?? 4500));
  await page.screenshot({ path: `${out}/${name}.png` });
  await page.close();
  console.log('ok', name);
}
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
