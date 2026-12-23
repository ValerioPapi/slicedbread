// Measures the "New project" dialog in a headless Chrome: mounted nodes and time
// per frame while scrolling the list of templates.
//
//   npx tsx tests/wizard-perf.ts [url]
//
// It needs the service running (npm run serve). It is not part of `npm test`.

import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:4517/';

// With the real graphics card: without it, drawing goes through the CPU and the
// times do not resemble those of the editor open in Chrome.
const args = ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ headless: true, channel: 'chrome', args }).catch(() => chromium.launch({ headless: true }));
// Retina screen of a MacBook: density 2, four times the pixels to draw.
const page = await browser.newPage({ viewport: { width: 1728, height: 1000 }, deviceScaleFactor: 2 });
// The interface in English: the buttons are looked up by name.
await page.addInitScript(() => localStorage.setItem('slicedbread.lang', 'en'));
await page.goto(url);
// Reference: a screenshot of the home page, without thumbnails.
await page.waitForTimeout(500);
const shotStart = performance.now();
await page.screenshot();
const baselineShotMs = Math.round(performance.now() - shotStart);
// Opening the dialog: from the click to the first frame drawn.
const openMs = await page.evaluate(`(async () => {
  const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'New project');
  const t0 = performance.now();
  button.click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return Math.round(performance.now() - t0);
})()`);
await page.waitForSelector('.template-card');
await page.waitForTimeout(1500);

// Chrome trace during the scroll: total work by type, including the work outside
// the main thread (raster), which the frames do not show.
await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc'] });

// Scripts go to the page as text: tsx adds a helper (`__name`) to the functions
// that does not exist in the page.
const result = await page.evaluate(`(async () => {
  const body = document.querySelector('.wizard-body');
  const nodes = () => document.querySelectorAll('.wizard *').length;
  const comps = () => document.querySelectorAll('.wizard [data-comp]').length;
  const open = { nodes: nodes(), compositions: comps() };
  let peakNodes = open.nodes;
  let peakComps = open.compositions;
  const scroll = async () => {
    body.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 300));
    const frames = [];
    await new Promise((done) => {
      let last = performance.now();
      const step = () => {
        const now = performance.now();
        frames.push(now - last);
        last = now;
        body.scrollTop += 60;
        peakNodes = Math.max(peakNodes, nodes());
        peakComps = Math.max(peakComps, comps());
        if (body.scrollTop + body.clientHeight < body.scrollHeight - 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    const sorted = [...frames].sort((a, b) => a - b);
    const at = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]);
    return { count: frames.length, medianMs: at(0.5), p90Ms: at(0.9), maxMs: at(1), over50Ms: frames.filter((f) => f > 50).length, totalMs: Math.round(frames.reduce((a, b) => a + b, 0)) };
  };
  const first = await scroll();
  const second = await scroll();
  return {
    cards: document.querySelectorAll('.template-card').length,
    open,
    peak: { nodes: peakNodes, compositions: peakComps },
    firstScroll: first,
    secondScroll: second,
  };
})()`) as Record<string, unknown>;

const trace = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: { name: string; ph: string; dur?: number }[] };
const work: Record<string, number> = {};
for (const e of trace.traceEvents) {
  if (e.ph !== 'X' || !e.dur) continue;
  if (!['RasterTask', 'Layout', 'UpdateLayoutTree', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'FunctionCall', 'UpdateLayer', 'ImageDecodeTask'].includes(e.name)) continue;
  work[e.name] = (work[e.name] ?? 0) + e.dur / 1000;
}
const workMs = Object.fromEntries(Object.entries(work).map(([k, v]) => [k, Math.round(v)]).sort((x, y) => (y[1] as number) - (x[1] as number)));
const workTotalMs = (Object.values(workMs) as number[]).reduce((x, y) => x + y, 0);

// Click on a card: how long before the next frame.
const click = await page.evaluate(`(async () => {
  document.querySelector('.wizard-body').scrollTop = 0;
  await new Promise((r) => setTimeout(r, 300));
  const card = document.querySelectorAll('.template-card')[2];
  const t0 = performance.now();
  card.click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return Math.round(performance.now() - t0);
})()`);

// Pointer crossing the cards after seeing the whole list: each pass changes the
// state of a card and costs a frame.
await page.evaluate(`(() => { window.__frames = []; let last = performance.now(); const tick = () => { const now = performance.now(); window.__frames.push(now - last); last = now; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); })()`);
for (let i = 0; i < 40; i++) {
  await page.mouse.move(200 + ((i * 331) % 1300), 200 + ((i * 197) % 600));
  await page.waitForTimeout(40);
}
const hover = (await page.evaluate(`(() => { cancelAnimationFrame(window.__raf); const f = window.__frames.sort((a, b) => a - b); return { p90Ms: Math.round(f[Math.floor(f.length * 0.9)]), maxMs: Math.round(f[f.length - 1]), over50Ms: f.filter((x) => x > 50).length }; })()`)) as Record<string, number>;

// Drawing of the visible area: time of a screenshot at eight heights of the list.
// The frame count only sees the main thread, not the drawing.
const paints: number[] = [];
for (let i = 0; i < 8; i++) {
  await page.evaluate(`(() => { const b = document.querySelector('.wizard-body'); b.scrollTop = (b.scrollHeight - b.clientHeight) * ${i} / 7; })()`);
  await page.waitForTimeout(250);
  const t0 = performance.now();
  await page.screenshot();
  paints.push(Math.round(performance.now() - t0));
}

const gpu = await page.evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl'); const ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'none'; })()`);

console.log(JSON.stringify({ url, gpu, openMs, ...result, workMs, workTotalMs, clickToPaintMs: click, hover, screenshotMs: { baseline: baselineShotMs, each: paints, mean: Math.round(paints.reduce((a, b) => a + b, 0) / paints.length) } }, null, 2));
await browser.close();
