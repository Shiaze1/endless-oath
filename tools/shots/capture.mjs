// Real screenshots of the V1.7 screens: node tools/shots/capture.mjs <url> <save.json> <outdir> [screen...]
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, savePath, outDir, ...only] = process.argv.slice(2);
const save = readFileSync(savePath, 'utf8');
const screens = only.length ? only : ['inventory', 'runes', 'talents', 'cube', 'portals', 'loot', 'status'];
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const [mode, viewport, scale] of [['desktop', { width: 1672, height: 941 }, 1], ['mobile', { width: 390, height: 844 }, 2]]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale });
  await ctx.addInitScript((s) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      // stamp the save as just written, so offline progress does not move the demo state
      const env = JSON.parse(s);
      env.savedAt = Date.now();
      localStorage.setItem('ed.save', JSON.stringify(env));
      localStorage.setItem('ed.account.guest', '1');
      sessionStorage.setItem('seeded', '1');
    }
  }, save);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${mode}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${mode} console: ${m.text()}`));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  for (const id of screens) {
    await page.evaluate((sid) => (window.location.hash = `tela=${sid}`), id);
    await page.waitForTimeout(700);
    if (mode === 'mobile') {
      // the overlay scrolls inside a fixed box: grow the viewport to its content so the capture shows the whole screen
      const hgt = await page.evaluate(() => document.querySelector('.v17-overlay:not([hidden])')?.scrollHeight ?? 844);
      await page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, hgt) });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${outDir}/${id}-${mode}.png` });
      await page.setViewportSize(viewport);
    } else {
      await page.screenshot({ path: `${outDir}/${id}-${mode}.png` });
    }
  }
  await ctx.close();
}
await browser.close();
if (errors.length) console.log(errors.join('\n'));
console.log('ok');
