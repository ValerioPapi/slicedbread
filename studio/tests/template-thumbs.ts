// Photographs every card of the "New project" dialog at high density, to compare
// the template thumbnails with the real result.
//
//   npx tsx tests/template-thumbs.ts <folder> [url]
//
// It needs the service running. It only opens the dialog: it creates no projects.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2];
if (!out) throw new Error('An output folder is required');
const url = process.argv[3] ?? 'http://127.0.0.1:4517/';
fs.mkdirSync(out, { recursive: true });
const args = ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ headless: true, channel: 'chrome', args }).catch(() => chromium.launch({ headless: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 3 });
  // The interface in English: the buttons are looked up by name.
  await page.addInitScript(() => localStorage.setItem('slicedbread.lang', 'en'));
  await page.goto(url);
  await page.waitForTimeout(500);
  await page.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'New project').click()`);
  await page.waitForSelector('.template-card');
  const cards = await page.$$('.template-card');
  for (const [i, card] of cards.entries()) {
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const name = (await card.innerText()).split('\n')[0].trim().replace(/[^\p{L}\p{N}]+/gu, '-');
    await card.screenshot({ path: `${out}/${String(i).padStart(2, '0')}-${name}.png` });
  }
  console.log(`${cards.length} cards`);
} finally {
  await browser.close();
}
