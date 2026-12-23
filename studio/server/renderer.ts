// Preview and export with Chromium: loads the same component as the editor and
// cuts the continuous composition into one PNG per image.

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright-core';
import { Issue, TextMeasure, hasErrors, measureChecks, staticChecks } from '../shared/checks.ts';
import { applyAccepted, contrastChecks } from '../shared/quality.ts';
import { msg } from '../shared/messages.ts';
import { decodePng } from './png.ts';
import { FORMATS, canvasSize, formatOf, frameX } from '../shared/model.ts';
import { TEMPLATES } from '../shared/template.ts';
import { HttpError, getProject, pngSize, resolveInProject } from './store.ts';

const run = promisify(execFile);

let baseUrl = '';
export function setBaseUrl(url: string): void {
  baseUrl = url;
}

let browser: Promise<Browser> | null = null;
let idleTimer: NodeJS.Timeout | null = null;

async function launch(): Promise<Browser> {
  const attempts: Parameters<typeof chromium.launch>[0][] = [{ channel: 'chrome' }, {}, { channel: 'msedge' }];
  let last: unknown;
  for (const options of attempts) {
    try {
      return await chromium.launch({ headless: true, ...options });
    } catch (e) {
      last = e;
    }
  }
  throw new HttpError(500, `Could not start Chrome to draw the images. Install Google Chrome or run "npx playwright install chromium". (${(last as Error)?.message?.split('\n')[0]})`);
}

async function getBrowser(): Promise<Browser> {
  if (idleTimer) clearTimeout(idleTimer);
  if (!browser) {
    browser = launch();
    browser.catch(() => (browser = null));
  }
  const b = await browser;
  if (!b.isConnected()) {
    browser = null;
    return getBrowser();
  }
  idleTimer = setTimeout(() => void closeBrowser(), 120_000);
  idleTimer.unref();
  return b;
}

export async function closeBrowser(): Promise<void> {
  const b = browser;
  browser = null;
  if (b) await (await b.catch(() => null))?.close().catch(() => undefined);
}

// One render at a time: the pages are large.
let chain: Promise<unknown> = Promise.resolve();
/** Renders requested by exports, checks and previews: they go before the thumbnails. */
let urgent = 0;
function serial<T>(task: () => Promise<T>): Promise<T> {
  urgent++;
  const next = chain.then(task, task);
  chain = next.catch(() => undefined);
  next.then(() => urgent--, () => urgent--);
  return next;
}

/**
 * A render that can wait (the project thumbnails): it starts only when nothing
 * else is queued. The caller sends one at a time, so an export requested in the
 * meantime waits at most for the render already in progress.
 */
export async function whenIdle<T>(task: () => Promise<T>): Promise<T> {
  while (urgent > 0) await chain;
  const next = chain.then(task, task);
  chain = next.catch(() => undefined);
  return next;
}

/** Width of one image in the project thumbnail, in pixels: enough for cards 250 points wide on Retina screens. */
export const THUMB_FRAME_WIDTH = 140;

/**
 * Thumbnail of the whole project in the source language: the images in a row with
 * the store gap, rounded corners, transparent background. Missing captures get
 * placeholder screens, as in the draft. To be called inside whenIdle.
 */
export async function renderThumb(projectId: string): Promise<{ png: Buffer; revision: number }> {
  const project = getProject(projectId);
  const fmt = formatOf(project);
  const fw = THUMB_FRAME_WIDTH;
  const size = canvasSize(project);
  const scale = fw / fmt.width;
  const viewport = { width: Math.ceil(size.width * scale) + 8, height: Math.ceil(size.height * scale) + 8 };
  const { page } = await openPage(projectId, project.sourceLocale, { render: 'thumb', draft: '1', fw: String(fw) }, viewport);
  try {
    const png = await page.locator('#preview-root').screenshot({ type: 'png', omitBackground: true });
    return { png, revision: project.revision };
  } finally {
    await page.close();
  }
}

interface StudioState {
  ready: boolean;
  error?: string;
  measures: TextMeasure[];
}

async function openPage(projectId: string, locale: string, query: Record<string, string>, viewport: { width: number; height: number }): Promise<{ page: Page; state: StudioState }> {
  const b = await getBrowser();
  const page = await b.newPage({ viewport, deviceScaleFactor: 1 });
  try {
    const params = new URLSearchParams({ project: projectId, locale, ...query });
    await page.goto(`${baseUrl}/?${params}`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as unknown as { __studio?: StudioState }).__studio?.ready === true, undefined, { timeout: 30_000 });
    const state = await page.evaluate(() => (window as unknown as { __studio: StudioState }).__studio);
    if (state.error) throw new HttpError(500, `Could not draw the images: ${state.error}`);
    return { page, state };
  } catch (e) {
    await page.close().catch(() => undefined);
    if (e instanceof HttpError) throw e;
    throw new HttpError(500, `Could not draw the images for ${locale}: ${(e as Error).message.split('\n')[0]}`);
  }
}

export interface CheckReport {
  ok: boolean;
  revision: number;
  errors: number;
  warnings: number;
  issues: Issue[];
}

function report(revision: number, all: Issue[], projectId?: string): CheckReport {
  const issues = projectId ? applyAccepted(getProject(projectId), all) : all;
  return {
    ok: !hasErrors(issues),
    revision,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    issues,
  };
}

function pickLocales(projectId: string, locales?: string[]): string[] {
  const project = getProject(projectId);
  if (!locales?.length) return project.locales;
  for (const l of locales) if (!project.locales.includes(l)) throw new HttpError(422, `Language not in the project: ${l}`);
  return locales;
}

export function checkProject(projectId: string, locales?: string[]): Promise<CheckReport> {
  return serial(async () => {
    const list = pickLocales(projectId, locales);
    const project = getProject(projectId);
    const issues = staticChecks(project, list);
    const size = canvasSize(project);
    for (const locale of list) {
      const { page, state } = await openPage(projectId, locale, { render: 'canvas' }, size);
      try {
        issues.push(...measureChecks(project, locale, state.measures));
        issues.push(...(await contrastOnPage(page, project, locale, state.measures, size)));
      } finally {
        await page.close();
      }
    }
    return report(project.revision, issues, projectId);
  });
}

/** Capture scale for the contrast check: enough for lines of text of 40 px and up. */
const CONTRAST_SCALE = 0.25;

/** Captures the composition without texts, small, and measures the contrast of each text against what is behind it. */
async function contrastOnPage(page: Page, project: ReturnType<typeof getProject>, locale: string, measures: TextMeasure[], size: { width: number; height: number }): Promise<Issue[]> {
  if (!measures.length) return [];
  await page.addStyleTag({ content: `[data-type="text"]{visibility:hidden!important}[data-comp]{transform:scale(${CONTRAST_SCALE});transform-origin:0 0}` });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
  const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: Math.ceil(size.width * CONTRAST_SCALE), height: Math.ceil(size.height * CONTRAST_SCALE) } });
  return contrastChecks(project, locale, measures, decodePng(buf, 'contrast'), CONTRAST_SCALE);
}

export interface ExportResult extends CheckReport {
  exported: boolean;
  draft: boolean;
  folder?: string;
  zip?: string;
  files: { locale: string; format: string; file: string; width: number; height: number }[];
  message: string;
}

function slug(s: string): string {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-') || 'image';
}

export function exportProject(projectId: string, options: { draft?: boolean; locales?: string[] } = {}): Promise<ExportResult> {
  return serial(async () => {
    const draft = !!options.draft;
    const list = pickLocales(projectId, options.locales);
    const project = getProject(projectId);
    const fmt = formatOf(project);
    const size = canvasSize(project);
    const issues = staticChecks(project, list);
    const pages: { locale: string; page: Page }[] = [];
    try {
      for (const locale of list) {
        const { page, state } = await openPage(projectId, locale, { render: 'canvas', ...(draft ? { draft: '1' } : {}) }, size);
        pages.push({ locale, page });
        issues.push(...measureChecks(project, locale, state.measures));
      }
      if (!draft && hasErrors(applyAccepted(project, issues))) {
        const r = report(project.revision, issues, projectId);
        return { ...r, exported: false, draft, files: [], message: `Final export blocked: ${r.errors} ${r.errors === 1 ? 'issue' : 'issues'} to fix.` };
      }

      const folder = resolveInProject(projectId, path.join('exports', draft ? 'draft' : 'final'));
      await fs.rm(folder, { recursive: true, force: true });
      const files: ExportResult['files'] = [];
      for (const { locale, page } of pages) {
        const dir = path.join(folder, locale, fmt.id);
        await fs.mkdir(dir, { recursive: true });
        for (let i = 0; i < project.frames.length; i++) {
          const name = `${String(i + 1).padStart(2, '0')}-${slug(project.frames[i].name)}.png`;
          const file = path.join(dir, name);
          const buf = await page.screenshot({ type: 'png', clip: { x: frameX(project, i), y: 0, width: fmt.width, height: fmt.height } });
          await fs.writeFile(file, buf);
          const png = pngSize(buf);
          if (!png || png.width !== fmt.width || png.height !== fmt.height) {
            issues.push({ severity: 'error', code: 'export-size', locale, frame: i, ...msg('{file} is {got}, but it should be {want}.', { file: `${locale}/${name}`, got: `${png?.width}×${png?.height}`, want: `${fmt.width}×${fmt.height}` }) });
          }
          files.push({ locale, format: fmt.id, file, width: png?.width ?? 0, height: png?.height ?? 0 });
        }
      }
      const r = report(project.revision, issues, projectId);
      if (!draft && !r.ok) {
        await fs.rm(folder, { recursive: true, force: true });
        return { ...r, exported: false, draft, files: [], message: 'Export canceled: the images produced don’t have the expected size.' };
      }
      let zip: string | undefined;
      if (!draft) {
        zip = resolveInProject(projectId, path.join('exports', `${project.id}-app-store.zip`));
        await fs.rm(zip, { force: true });
        try {
          await run('zip', ['-r', '-q', zip, '.'], { cwd: folder });
        } catch {
          zip = undefined;
        }
      }
      const count = `${files.length} PNGs in ${list.length} ${list.length === 1 ? 'language' : 'languages'}`;
      return {
        ...r, exported: true, draft, folder, zip, files,
        message: draft
          ? `Draft exported (${count}). ${r.errors ? `${r.errors === 1 ? '1 issue still blocks' : `${r.errors} issues still block`} the final export.` : 'No blocking issues.'}`
          : `Final export complete: ${count}.`,
      };
    } finally {
      for (const { page } of pages) await page.close().catch(() => undefined);
    }
  });
}

export interface SheetOptions {
  locales: string[];
  /** Image indexes; all of them if missing. */
  frames?: number[];
  frameWidth?: number;
  gap?: number;
  labels?: boolean;
}

/** PNG sheet: one row per language with the chosen images, to look at the result (agents and previews). */
export function sheetPng(projectId: string, options: SheetOptions): Promise<Buffer> {
  return serial(async () => {
    const locales = pickLocales(projectId, options.locales);
    const project = getProject(projectId);
    const fmt = formatOf(project);
    const frames = options.frames?.length ? options.frames : project.frames.map((_, i) => i);
    for (const f of frames) if (!Number.isInteger(f) || f < 0 || f >= project.frames.length) throw new HttpError(422, `Image ${f} does not exist: the project has ${project.frames.length} (counting from 0)`);
    const fw = Math.min(fmt.width, Math.max(80, Math.round(options.frameWidth ?? 280)));
    const gap = Math.max(0, options.gap ?? 16);
    const labels = options.labels !== false;
    const rowH = (fw * fmt.height) / fmt.width + (labels ? 48 : 0);
    const viewport = { width: Math.ceil(frames.length * fw + (frames.length - 1) * gap + 60), height: Math.ceil(locales.length * (rowH + 20) + 60) };
    const query: Record<string, string> = { render: 'sheet', locales: locales.join(','), frames: frames.join(','), fw: String(fw), gap: String(gap), labels: labels ? '1' : '0' };
    const { page } = await openPage(projectId, locales[0], query, viewport);
    try {
      return await page.locator('#preview-root').screenshot({ type: 'png' });
    } finally {
      await page.close();
    }
  });
}

/** Catalog of the built-in templates with their look: all of them small, or a few larger ones to compare. */
export function templatesPng(ids: string[], format = 'iphone-6.9'): Promise<Buffer> {
  return serial(async () => {
    const known = TEMPLATES.map((t) => t.id);
    for (const id of ids) if (!known.includes(id)) throw new HttpError(422, `Unknown template: ${id}. Available: ${known.join(', ')}`);
    const list = ids.length ? ids : known;
    const fmt = FORMATS[format] ?? FORMATS['iphone-6.9'];
    const columns = list.length > 4 ? 2 : 1;
    const fw = list.length > 4 ? 150 : 220;
    const rows = Math.ceil(list.length / columns);
    const viewport = { width: columns * (fw * 4 + 80) + 80, height: Math.ceil(rows * ((fw * fmt.height) / fmt.width + 70) + 60) };
    const { page } = await openPage('', 'en-US', { render: 'templates', ids: list.join(','), format: fmt.id, fw: String(fw), columns: String(columns) }, viewport);
    try {
      return await page.locator('#preview-root').screenshot({ type: 'png' });
    } finally {
      await page.close();
    }
  });
}

export function previewPng(projectId: string, locale: string, options: { gap?: number; frameWidth?: number; view?: string } = {}): Promise<Buffer> {
  return serial(async () => {
    pickLocales(projectId, [locale]);
    const project = getProject(projectId);
    const fmt = formatOf(project);
    const frameWidth = Math.min(600, Math.max(120, options.frameWidth ?? 280));
    const gap = Math.max(0, options.gap ?? 16);
    const n = project.frames.length;
    const viewport = { width: Math.ceil(n * frameWidth + (n - 1) * gap + 80), height: Math.ceil((frameWidth * fmt.height) / fmt.width + 80) };
    const { page } = await openPage(projectId, locale, { render: 'preview', draft: '1', gap: String(gap), fw: String(frameWidth) }, viewport);
    try {
      return await page.locator('#preview-root').screenshot({ type: 'png' });
    } finally {
      await page.close();
    }
  });
}
