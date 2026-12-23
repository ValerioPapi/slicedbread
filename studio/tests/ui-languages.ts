// Tour of the interface in the three languages and at several widths, on a test
// service with temporary data: photographs the main screens and reports clipped
// texts and a top bar that goes out of the window.
//
//   npm run build && npx tsx tests/ui-languages.ts <working folder>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { freePort, stopService } from './test-service.ts';

const work = path.resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('A working folder is required');
const data = path.join(work, 'data');
const shots = path.join(work, 'shots');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(shots, { recursive: true });
const captures = path.resolve(import.meta.dirname, '../../demo-ios/captures');
const port = await freePort();
const base = `http://127.0.0.1:${port}`;

const service = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
  cwd: path.resolve(import.meta.dirname, '..'),
  env: { ...process.env, STUDIO_PORT: port, SLICEDBREAD_DATA: data },
  stdio: 'ignore',
});

async function api(method: string, url: string, body?: unknown) {
  const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', origin: base }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Clipped texts (content wider than its box) and top bar out of the window. */
async function clipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const bar = document.querySelector('.topbar');
    if (bar) {
      for (const child of bar.querySelectorAll('button, input, .chip, .sync')) {
        const r = child.getBoundingClientRect();
        if (r.width && r.right > window.innerWidth + 1) out.push(`outside the window: ${(child as HTMLElement).innerText || (child as HTMLElement).title || child.className}`);
      }
      if (bar.scrollWidth > bar.clientWidth + 1) out.push(`top bar wider than the window by ${bar.scrollWidth - bar.clientWidth}px`);
    }
    for (const el of document.querySelectorAll<HTMLElement>('button, label, h1, h2, h3, h4, span, strong, small, p, option, .row-label, .chip')) {
      const style = getComputedStyle(el);
      // Long layer names end with an ellipsis on purpose.
      if (!el.offsetParent || !el.innerText?.trim() || el.closest('.side-list')) continue;
      const hides = style.overflow !== 'visible' || style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap';
      if (hides && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0) out.push(`clipped: "${el.innerText.trim().slice(0, 60)}" (${el.scrollWidth}>${el.clientWidth})`);
    }
    return [...new Set(out)];
  });
}

const report: Record<string, string[]> = {};
const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true }));
try {
  for (let i = 0; i < 50; i++) {
    try {
      await api('GET', '/api/health');
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  const project = await api('POST', '/api/projects', { name: 'Language tour', template: 'lagoon', sourceLocale: 'en-US', locales: ['en-US', 'it'] });
  await api('POST', `/api/projects/${project.id}/captures/import-folder`, { folder: captures });

  for (const lang of ['en', 'it', 'es']) {
    for (const width of [1024, 1440, 1720]) {
      const tag = `${lang}-${width}`;
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      await page.addInitScript((l) => localStorage.setItem('slicedbread.lang', l), lang);
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
      const shot = async (name: string) => {
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(shots, `${tag}-${name}.png`) });
        problems.push(...(await clipped(page)).map((p) => `${name}: ${p}`));
      };

      await page.goto(base);
      await page.waitForSelector('.tile-open');
      await shot('home');
      await page.click('.home-bar .btn.primary');
      await page.waitForSelector('.template-card');
      await shot('new');
      await page.keyboard.press('Escape');
      await page.click('.tile-open');
      await page.waitForSelector('.topbar');
      await page.waitForTimeout(600);
      await shot('editor');
      // Second project language: "Tweak only …" appears above the canvas.
      await page.click('.side-section:first-child .side-list li:nth-child(2)');
      await shot('second-language');
      await page.click('.side-section:first-child .side-list li:nth-child(1)');
      if (width === 1440) {
        const layers = await page.$$('.grow-section .side-list li');
        for (const [i, li] of layers.slice(0, 8).entries()) {
          await li.click();
          await shot(`layer-${i}`);
        }
        await page.click('.bg-layer');
        await shot('background');
        await page.keyboard.press('Escape');
        await page.click('.checks-btn');
        await shot('checks');
        await page.keyboard.press('Escape');
        await page.click('.topbar .btn.primary');
        await shot('export');
        await page.keyboard.press('Escape');
        await page.click('.lang-btn');
        await shot('languages');
        await page.keyboard.press('Escape');
      }
      report[tag] = problems;
      await page.close();
    }
  }
} finally {
  await browser.close();
  service.kill();
  stopService(port);
}
for (const [tag, problems] of Object.entries(report)) {
  console.log(`${tag}: ${problems.length ? '' : 'ok'}`);
  for (const p of problems) console.log(`  ${p}`);
}
