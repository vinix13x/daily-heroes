import { chromium } from 'playwright-core';
import path from 'node:path';
const out = process.argv[2];
const file = 'file://' + path.resolve('dist/index.html');
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
async function open(vw, vh, t, cfgPatch) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (cfgPatch) await page.addInitScript((p) => localStorage.setItem('daily-heroes:config:v1', JSON.stringify(p)), cfgPatch);
  await page.goto(`${file}?t=${t}`);
  await page.waitForFunction(() => document.querySelectorAll('.hero-sprite').length >= 8, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  return page;
}
// 1) bezel compensation 2x2, 80px gaps, with guides
let p = await open(3840, 2160, '2026-12-08T09:30:00', { videowall: { cols: 2, rows: 2, bezelX: 80, bezelY: 80, safeMargin: 24, fit: 'contain', showGuides: true } });
console.log('tiles:', await p.locator('.tile').count());
await p.screenshot({ path: `${out}/bezel.png` });
await p.close();
// 2) settings panel on a 1920x1080 PC, heroes tab + videowall tab + events tab
p = await open(1920, 1080, '2026-12-08T09:30:00');
await p.keyboard.press('F2');
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/settings-herois.png` });
await p.getByRole('button', { name: 'Eventos' }).click();
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/settings-eventos.png` });
// change a name and check persistence after reload
await p.getByRole('button', { name: 'Heróis' }).click();
await p.locator('.st-field input[type=text]').first().fill('ANA');
await p.waitForTimeout(600);
await p.reload();
await p.waitForFunction(() => document.querySelectorAll('.hero-sprite').length >= 8, null, { timeout: 60000 });
const names = await p.locator('.hero-name').allTextContents();
console.log('names after reload:', names.slice(0, 3));
// test-event button
await p.keyboard.press('F2');
await p.getByRole('button', { name: 'Eventos' }).click();
await p.getByRole('button', { name: '▶ Testar' }).nth(4).click();
await p.waitForTimeout(2500);
await p.keyboard.press('Escape');
await p.screenshot({ path: `${out}/preview-event.png` });
// long-run stability: 25 s of animation, count DOM nodes before/after
const n0 = await p.evaluate(() => document.getElementsByTagName('*').length);
await p.waitForTimeout(25000);
const n1 = await p.evaluate(() => document.getElementsByTagName('*').length);
console.log('dom nodes', n0, '->', n1);
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
