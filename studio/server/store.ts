// Project storage on disk and the single place where operations are applied.

import { createHash, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLang, tk } from '../shared/i18n.ts';
import { newBackgroundImage } from '../shared/background.ts';
import { parseAnchors } from '../shared/cutout.ts';
import { matchLocaleFolders, sceneFromFileName } from '../shared/captures.ts';
import { CaptureInfo, Project, canvasSize, fillTint, formatOf, isValidSceneName } from '../shared/model.ts';
import { Op, OpError, applyOps } from '../shared/ops.ts';
import { USER_TEMPLATE_PREFIX, createProject, isTemplate, projectFromTemplate, templateFromProject } from '../shared/template.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const STUDIO_ROOT = path.resolve(here, '..');
export const DATA_DIR = path.resolve(process.env.SLICEDBREAD_DATA ?? path.join(STUDIO_ROOT, '..', 'projects'));

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface ProjectEvent {
  project: Project;
  origin: string;
}

interface Entry {
  project: Project;
  /** key → (origin → last revision in which it touched the key) */
  touched: Map<string, Map<string, number>>;
  queue: Promise<unknown>;
}

const entries = new Map<string, Entry>();
export const events = new EventEmitter();
events.setMaxListeners(200);

export function isValidProjectId(id: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
}

export function projectDir(id: string): string {
  if (!isValidProjectId(id)) throw new HttpError(400, tk('Invalid project ID'));
  return path.join(DATA_DIR, id);
}

/** Resolves a relative path inside the project folder, without leaving it. */
export function resolveInProject(id: string, rel: string): string {
  const base = projectDir(id);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new HttpError(400, tk('Invalid path'));
  return full;
}

async function writeAtomic(file: string, data: string | Buffer): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

async function persist(project: Project): Promise<void> {
  await writeAtomic(path.join(projectDir(project.id), 'project.json'), JSON.stringify(project, null, 2) + '\n');
}

function load(id: string): Entry {
  const cached = entries.get(id);
  if (cached) return cached;
  const file = path.join(projectDir(id), 'project.json');
  if (!existsSync(file)) throw new HttpError(404, `Project not found: ${id}`);
  let project: Project;
  try {
    project = JSON.parse(readFileSync(file, 'utf8')) as Project;
  } catch {
    throw new HttpError(500, `The project.json of "${id}" cannot be read`);
  }
  if (project.schema !== 1) throw new HttpError(500, `Unsupported project version: ${project.schema}`);
  project.id = id;
  project.fonts ??= [];
  const entry: Entry = { project, touched: new Map(), queue: Promise.resolve() };
  entries.set(id, entry);
  return entry;
}

export function getProject(id: string): Project {
  return load(id).project;
}

export async function listProjects(): Promise<{ id: string; name: string; locales: string[]; frames: number; updatedAt: string; template?: boolean; format: string; sourceLocale: string; aspect: number; tint: string }[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const out = [];
  for (const dirent of await fs.readdir(DATA_DIR, { withFileTypes: true })) {
    if (!dirent.isDirectory() || !isValidProjectId(dirent.name)) continue;
    const file = path.join(DATA_DIR, dirent.name, 'project.json');
    try {
      const stat = await fs.stat(file);
      const p = getProject(dirent.name);
      const size = canvasSize(p);
      out.push({
        id: p.id, name: p.name, locales: p.locales, frames: p.frames.length, updatedAt: stat.mtime.toISOString(), format: p.format, sourceLocale: p.sourceLocale,
        // For the home page: thumbnail proportions and the color to show while it loads.
        aspect: size.width / size.height, tint: fillTint(p.background),
        ...(p.template ? { template: true } : {}),
      });
    } catch {
      // folder without a valid project: skipped
    }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function slugify(name: string): string {
  const s = name.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40);
  return s || 'project';
}

function freeId(name: string): string {
  const base = slugify(name);
  let id = base;
  for (let n = 2; existsSync(path.join(DATA_DIR, id)); n++) id = `${base}-${n}`;
  return id;
}

/** Uploaded images and fonts go with the composition; captures do not. */
async function copySharedFiles(from: string, to: string): Promise<void> {
  for (const dir of ['assets', 'fonts']) {
    const src = path.join(projectDir(from), dir);
    if (existsSync(src)) await fs.cp(src, path.join(projectDir(to), dir), { recursive: true });
  }
}

async function register(project: Project): Promise<Project> {
  project.revision = 1;
  await persist(project);
  entries.set(project.id, { project, touched: new Map(), queue: Promise.resolve() });
  return project;
}

/** `lang`: interface language of whoever creates the project; image and layer names of the built-in templates follow it. */
export async function createNewProject(name: string, options: { format?: string; sourceLocale?: string; locales?: string[]; template?: string; lang?: string }): Promise<Project> {
  const clean = String(name ?? '').trim() || 'New project';
  if (options.template?.startsWith(USER_TEMPLATE_PREFIX)) {
    const templateId = options.template.slice(USER_TEMPLATE_PREFIX.length);
    const template = getProject(templateId);
    const id = freeId(clean);
    await copySharedFiles(templateId, id);
    return register(projectFromTemplate(template, id, clean, options));
  }
  if (options.template && !isTemplate(options.template)) throw new HttpError(422, `Unknown template: ${options.template}`);
  return register(createProject(freeId(clean), clean, { ...options, lang: isLang(options.lang) ? options.lang : undefined }));
}

/** Saves a project's composition as a starting template, without the captures. */
export async function saveAsTemplate(id: string, name?: string): Promise<Project> {
  const source = getProject(id);
  const clean = String(name ?? '').trim() || source.name;
  const templateId = freeId(`template-${clean}`);
  await copySharedFiles(id, templateId);
  return register(templateFromProject(source, templateId, clean));
}

export async function deleteProject(id: string): Promise<void> {
  load(id);
  // Moved to the internal trash, not deleted: it can be recovered by hand.
  const trash = path.join(DATA_DIR, '.cestino');
  await fs.mkdir(trash, { recursive: true });
  await fs.rename(projectDir(id), path.join(trash, `${id}-${Date.now()}`));
  entries.delete(id);
}

/** A change conflicts if another client touched the same keys after baseRevision. */
function conflicts(touched: Map<string, Map<string, number>>, keys: string[], baseRevision: number, origin: string): string | null {
  for (const key of keys) {
    for (const [t, byOrigin] of touched) {
      const related = key === '*' || t === '*' || t === key || t.startsWith(key + ':') || key.startsWith(t + ':');
      if (!related) continue;
      for (const [who, rev] of byOrigin) if (who !== origin && rev > baseRevision) return key;
    }
  }
  return null;
}

/** Runs the changes to the same project one after the other. */
function enqueue<T>(entry: Entry, task: () => Promise<T>): Promise<T> {
  const run = entry.queue.then(task, task);
  entry.queue = run.catch(() => undefined);
  return run;
}

export interface ApplyResult {
  project: Project;
  inverse: Op[];
}

export function applyProjectOps(id: string, ops: Op[], options: { baseRevision?: number; origin?: string } = {}): Promise<ApplyResult> {
  const entry = load(id);
  return enqueue(entry, async () => {
    if (!Array.isArray(ops) || ops.length === 0) throw new HttpError(400, tk('No operations'));
    const origin = options.origin ?? 'server';
    let result;
    try {
      result = applyOps(entry.project, ops);
    } catch (e) {
      if (e instanceof OpError) throw new HttpError(422, e.message);
      throw e;
    }
    if (typeof options.baseRevision === 'number') {
      const key = conflicts(entry.touched, result.keys, options.baseRevision, origin);
      if (key) {
        throw new HttpError(409, tk('The project was changed in the meantime from another interface. Reload its state and try again.'), {
          project: entry.project,
          conflictKey: key,
        });
      }
    }
    const project = result.project;
    project.revision = entry.project.revision + 1;
    await persist(project);
    entry.project = project;
    for (const k of result.keys) {
      if (!entry.touched.has(k)) entry.touched.set(k, new Map());
      entry.touched.get(k)!.set(origin, project.revision);
    }
    events.emit(`project:${id}`, { project, origin } satisfies ProjectEvent);
    return { project, inverse: result.inverse };
  });
}

// ---------- Files: captures, images, fonts ----------

export function pngSize(buf: Buffer): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export async function setCapture(
  id: string,
  locale: string,
  scene: string,
  data: Buffer,
  meta: { declaredLocale?: string; origin?: string; clientOrigin?: string; addScene?: boolean } = {},
): Promise<Project> {
  const project = getProject(id);
  if (!project.locales.includes(locale)) throw new HttpError(422, `Language not in the project: ${locale}`);
  if (!isValidSceneName(scene)) throw new HttpError(422, tk('Invalid capture name: use lowercase letters, digits, "-" or "_"'));
  const size = pngSize(data);
  if (!size) throw new HttpError(422, tk('The capture must be a PNG file'));
  const ops: Op[] = [];
  if (!project.scenes.includes(scene)) {
    if (!meta.addScene) throw new HttpError(422, `Capture not in the project: ${scene}`);
    ops.push({ op: 'scene.add', scene });
  }
  const file = `captures/${locale}/${scene}.png`;
  await writeAtomic(resolveInProject(id, file), data);
  const info: CaptureInfo = {
    file,
    width: size.width,
    height: size.height,
    sha: createHash('sha256').update(data).digest('hex').slice(0, 16),
    updatedAt: new Date().toISOString(),
    ...(meta.declaredLocale ? { declaredLocale: meta.declaredLocale } : {}),
    ...(meta.origin ? { origin: meta.origin } : {}),
  };
  ops.push({ op: 'capture.set', locale, scene, info });
  return (await applyProjectOps(id, ops, { origin: meta.clientOrigin })).project;
}

export async function removeCapture(id: string, locale: string, scene: string, origin?: string): Promise<Project> {
  const project = getProject(id);
  const info = project.captures[locale]?.[scene];
  if (!info) throw new HttpError(404, `No capture ${locale}/${scene}`);
  const result = await applyProjectOps(id, [{ op: 'capture.set', locale, scene, info: null }], { origin });
  await fs.rm(resolveInProject(id, info.file), { force: true });
  return result.project;
}

export interface FolderImportResult {
  imported: { locale: string; scene: string; file: string }[];
  /** Anchors read from the <scene>.json or <scene>.anchors.json files next to the PNGs. */
  anchors: { locale: string; scene: string; names: string[]; skipped: string[] }[];
  skipped: { file: string; reason: string }[];
  project: Project;
}

/**
 * Imports <folder>/<language>/<scene>.png and, if present, <scene>.json (or
 * <scene>.anchors.json) with the anchors of the interface elements.
 */
export async function importCapturesFolder(id: string, folder: string, options: { addLocales?: boolean; origin?: string } = {}): Promise<FolderImportResult> {
  const root = path.resolve(folder);
  let dirs;
  try {
    dirs = await fs.readdir(root, { withFileTypes: true });
  } catch {
    throw new HttpError(422, `The folder cannot be read: ${root}`);
  }
  const imported: FolderImportResult['imported'] = [];
  const anchors: FolderImportResult['anchors'] = [];
  const skipped: FolderImportResult['skipped'] = [];
  const folders = dirs.filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort();
  for (const dir of matchLocaleFolders(folders, getProject(id).locales).map((m) => ({ name: m.folder, ...m }))) {
    let locale = dir.locale;
    if (!locale) {
      if (dir.candidates.length > 1) {
        skipped.push({ file: dir.name + '/', reason: `could be ${dir.candidates.join(', ')}: rename the folder with the full code` });
        continue;
      }
      if (!options.addLocales) {
        skipped.push({ file: dir.name + '/', reason: `language not in the project (${getProject(id).locales.join(', ')}): add it first` });
        continue;
      }
      await applyProjectOps(id, [{ op: 'locale.add', locale: dir.name }], { origin: options.origin });
      locale = dir.name;
    }
    // Images first, then anchors: a new capture removes the old ones.
    const files = (await fs.readdir(path.join(root, dir.name))).sort((a, b) => Number(a.toLowerCase().endsWith('.json')) - Number(b.toLowerCase().endsWith('.json')));
    for (const f of files) {
      const rel = `${dir.name}/${f}`;
      if (f.startsWith('.')) continue;
      if (f.toLowerCase().endsWith('.json')) {
        const { scene } = sceneFromFileName(f.replace(/(\.anchors)?\.json$/i, '.json'));
        if (!scene || !getProject(id).captures[locale]?.[scene]) {
          skipped.push({ file: rel, reason: `anchors without the capture ${scene}.png` });
          continue;
        }
        try {
          const parsed = parseAnchors(JSON.parse(await fs.readFile(path.join(root, dir.name, f), 'utf8')));
          if (Object.keys(parsed.anchors).length === 0) {
            skipped.push({ file: rel, reason: 'no valid anchor' });
            continue;
          }
          await applyProjectOps(id, [{ op: 'capture.anchors', locale, scene, anchors: parsed.anchors }], { origin: options.origin });
          anchors.push({ locale, scene, names: Object.keys(parsed.anchors), skipped: parsed.skipped });
        } catch (e) {
          skipped.push({ file: rel, reason: e instanceof SyntaxError ? 'Invalid JSON' : (e as Error).message });
        }
        continue;
      }
      if (!f.toLowerCase().endsWith('.png')) {
        skipped.push({ file: rel, reason: 'not a PNG' });
        continue;
      }
      const { scene, device } = sceneFromFileName(f);
      if (!scene) {
        skipped.push({ file: rel, reason: 'invalid capture name' });
        continue;
      }
      if (imported.some((i) => i.locale === locale && i.scene === scene)) {
        skipped.push({ file: rel, reason: `another file already gave the capture ${scene}` });
        continue;
      }
      try {
        const data = await fs.readFile(path.join(root, dir.name, f));
        // fastlane folders mix devices: keep the ones that match the project format.
        const size = device ? pngSize(data) : null;
        const fmt = formatOf(getProject(id));
        if (size && Math.abs(size.width / size.height / (fmt.width / fmt.height) - 1) > 0.01) {
          skipped.push({ file: rel, reason: `${device}: proportions differ from the project format` });
          continue;
        }
        await setCapture(id, locale, scene, data, { declaredLocale: dir.name, // Name only: the full path would reveal the Mac's user name and folders to whoever receives the project.
          origin: `folder ${path.basename(root)}`, clientOrigin: options.origin, addScene: true });
        imported.push({ locale, scene, file: rel });
      } catch (e) {
        skipped.push({ file: rel, reason: (e as Error).message });
      }
    }
  }
  return { imported, anchors, skipped, project: getProject(id) };
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']);
const FONT_EXT = new Set(['.ttf', '.otf', '.woff', '.woff2']);

function safeFileName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  const stem = slugify(path.basename(name, path.extname(name)));
  return `${stem}-${randomBytes(3).toString('hex')}${ext}`;
}

export async function saveAsset(id: string, filename: string, data: Buffer): Promise<string> {
  getProject(id);
  if (!IMAGE_EXT.has(path.extname(filename).toLowerCase())) throw new HttpError(422, tk('Unsupported image format'));
  const file = `assets/${safeFileName(filename)}`;
  await writeAtomic(resolveInProject(id, file), data);
  return file;
}

/** EXIF orientation of a JPEG (1..8), if declared. From 5 to 8 the image is shown rotated by a quarter turn. */
function jpegOrientation(buf: Buffer, start: number, length: number): number {
  if (buf.toString('latin1', start, start + 6) !== 'Exif\0\0') return 1;
  const tiff = start + 6;
  const little = buf.toString('latin1', tiff, tiff + 2) === 'II';
  const u16 = (o: number) => (little ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o: number) => (little ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const end = start + length;
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > end) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) break;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return 1;
}

/** Pixel size of a PNG, JPEG, GIF or WebP, as a browser shows it. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  const png = pngSize(buf);
  if (png) return png;
  try {
    if (buf.length > 10 && buf.toString('latin1', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    if (buf.length > 30 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
      const kind = buf.toString('latin1', 12, 16);
      if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let orientation = 1;
      let o = 2;
      while (o + 9 < buf.length) {
        if (buf[o] !== 0xff) return null;
        const marker = buf[o + 1];
        if (marker === 0xff) {
          o += 1;
          continue;
        }
        const length = buf.readUInt16BE(o + 2);
        if (marker === 0xe1) orientation = jpegOrientation(buf, o + 4, length - 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          const height = buf.readUInt16BE(o + 5), width = buf.readUInt16BE(o + 7);
          return orientation >= 5 ? { width: height, height: width } : { width, height };
        }
        o += 2 + length;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Sets a file as the background image, placed as the editor would: it fills the
 * whole composition or, with `repeat`, every screenshot.
 */
export async function setBackgroundImage(id: string, filename: string, data: Buffer, options: { repeat?: boolean; origin?: string } = {}): Promise<Project> {
  const size = imageSize(data);
  if (!size || !(size.width > 0) || !(size.height > 0)) throw new HttpError(422, tk('The background must be a readable PNG, JPEG, WebP or GIF file'));
  const file = await saveAsset(id, filename, data);
  const current = getProject(id);
  const next = newBackgroundImage(current, file, size, options.repeat ?? current.backgroundImage?.repeat);
  return (await applyProjectOps(id, [{ op: 'project.update', patch: { backgroundImage: { ...next, opacity: current.backgroundImage?.opacity ?? 1 } } }], { origin: options.origin })).project;
}

export async function saveFont(id: string, filename: string, data: Buffer, origin?: string): Promise<Project> {
  getProject(id);
  if (!FONT_EXT.has(path.extname(filename).toLowerCase())) throw new HttpError(422, tk('Unsupported font format (ttf, otf, woff, woff2)'));
  const file = `fonts/${safeFileName(filename)}`;
  await writeAtomic(resolveInProject(id, file), data);
  const family = path.basename(filename, path.extname(filename)).replace(/[^\w\s-]/g, '').trim() || 'Font';
  return (await applyProjectOps(id, [{ op: 'font.add', font: { family, file } }], { origin })).project;
}
