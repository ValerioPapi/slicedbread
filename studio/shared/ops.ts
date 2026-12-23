// Operations on the project. The browser and MCP go through the same applyOp, run by
// the service: each operation also returns its inverse (to undo) and the keys it
// touched (to detect concurrent changes).

import {
  BackgroundImage,
  CaptureInfo,
  LAYOUT_KEYS,
  LayoutPatch,
  SourceRect,
  CustomFont,
  Element,
  DropShadow,
  FORMATS,
  Fill,
  Frame,
  Project,
  setCropGap,
  deviceAspect,
  formatOf,
  isValidLocale,
  isValidSceneName,
  WATCH_BANDS,
  WATCH_FINISHES,
  WATCH_MODELS,
  watchBandOf,
  watchModelOf,
} from './model.ts';
import { backgroundTarget, fitBackground, refitBackground } from './background.ts';
import { GRAPHICS } from './graphics.ts';
import { MAX_TILT } from './solid.ts';
import { SHAPES } from './shapes.ts';
import { cleanRect, cutoutSource, isValidAnchorName, sourceAspect } from './cutout.ts';

/** `backgroundImage`: the given fields are merged into the existing background; null removes it. */
export type ProjectPatch = Partial<Pick<Project, 'name' | 'cropGap' | 'background' | 'format' | 'sourceLocale' | 'acceptedIssues'>> & { backgroundImage?: Partial<BackgroundImage> | null };

export type Op =
  | { op: 'project.update'; patch: ProjectPatch }
  | { op: 'frame.add'; frame: Frame; index?: number }
  | { op: 'frame.remove'; id: string }
  | { op: 'frame.update'; id: string; patch: { name: string } }
  | { op: 'frame.move'; id: string; index: number }
  | { op: 'locale.add'; locale: string }
  | { op: 'locale.remove'; locale: string }
  | { op: 'scene.add'; scene: string }
  | { op: 'scene.remove'; scene: string }
  | { op: 'element.add'; element: Element; index?: number; texts?: Record<string, string> }
  | { op: 'element.remove'; id: string }
  | { op: 'element.update'; id: string; patch: Record<string, unknown> }
  | { op: 'element.move'; id: string; index: number }
  | { op: 'text.set'; id: string; locale: string; text: string }
  | { op: 'capture.set'; locale: string; scene: string; info: CaptureInfo | null }
  /** Anchors of a capture: `merge` adds them to the existing ones, otherwise it replaces them; null for a name removes it. */
  | { op: 'capture.anchors'; locale: string; scene: string; anchors: Record<string, SourceRect | null>; merge?: boolean }
  /** Tweak for one language: the fields are merged into the existing ones; null removes a field. */
  | { op: 'layout.set'; locale: string; id: string; patch: Partial<Record<keyof LayoutPatch, number | boolean | null>> }
  /** Removes the tweaks: of one element in one language, or in all languages if `locale` is missing. */
  | { op: 'layout.clear'; id: string; locale?: string }
  | { op: 'font.add'; font: CustomFont }
  | { op: 'font.remove'; family: string }
  | { op: 'restore'; patch: Partial<Project> };

export class OpError extends Error {}

export interface OpResult {
  project: Project;
  inverse: Op[];
  /** Logical keys touched; '*' means the whole structure. */
  keys: string[];
}

const ELEMENT_FIELDS: Record<string, readonly string[]> = {
  common: ['name', 'x', 'y', 'w', 'h', 'rotation', 'opacity', 'hidden', 'locked', 'group'],
  text: [
    'fontFamily', 'fontSize', 'fontWeight', 'color', 'align', 'valign', 'lineHeight', 'letterSpacing', 'allowSplit', 'accentColor',
    'accentBackground', 'accentItalic', 'italic', 'highlight', 'strokeColor', 'strokeWidth', 'textShadow', 'autoFit', 'minFontSize',
  ],
  device: ['scene', 'bezel', 'shadow', 'device', 'watchModel', 'watchFinish', 'band', 'bandColor', 'tiltX', 'tiltY'],
  image: ['file', 'fit', 'radius', 'dropShadow', 'flipX'],
  shape: ['fill', 'radius', 'ellipse', 'shape', 'points', 'amount', 'sweep', 'blur', 'strokeColor', 'strokeWidth', 'dropShadow'],
  graphic: ['graphic', 'color', 'flipX'],
  lens: ['scene', 'focusX', 'focusY', 'zoom', 'radius', 'ellipse', 'strokeColor', 'strokeWidth', 'shadow'],
  cutout: ['scene', 'sx', 'sy', 'sw', 'sh', 'anchor', 'pad', 'radius', 'ellipse', 'strokeColor', 'strokeWidth', 'dropShadow', 'tiltX', 'tiltY', 'allowSplit'],
};

export const ELEMENT_TYPES = ['text', 'device', 'image', 'shape', 'graphic', 'lens', 'cutout'] as const;

const OPTIONAL = new Set([
  'hidden', 'locked', 'group', 'allowSplit', 'accentColor', 'ellipse', 'flipX', 'device', 'watchModel', 'watchFinish', 'band', 'bandColor', 'tiltX', 'tiltY',
  'shape', 'points', 'amount', 'sweep', 'blur', 'strokeColor', 'strokeWidth', 'dropShadow',
  'accentBackground', 'accentItalic', 'italic', 'highlight', 'textShadow', 'autoFit', 'minFontSize', 'anchor', 'pad',
]);
const NUMERIC = new Set([
  'x', 'y', 'w', 'h', 'rotation', 'opacity', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'radius', 'tiltX', 'tiltY',
  'points', 'amount', 'sweep', 'blur', 'strokeWidth', 'focusX', 'focusY', 'zoom', 'minFontSize', 'sx', 'sy', 'sw', 'sh', 'pad',
]);

function fail(msg: string): never {
  throw new OpError(msg);
}

function checkFill(fill: Fill): void {
  if (!fill || (fill.type !== 'solid' && fill.type !== 'linear' && fill.type !== 'radial')) fail('Invalid fill');
  if (fill.type !== 'solid' && (!Array.isArray(fill.stops) || fill.stops.length < 2)) fail('A gradient needs at least two colors');
}

const BACKGROUND_FIELDS = ['file', 'width', 'height', 'x', 'y', 'w', 'h', 'opacity', 'repeat'];

function normalizeBackgroundImage(current: BackgroundImage | undefined, patch: unknown): BackgroundImage {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) fail('Invalid background image');
  for (const k of Object.keys(patch)) if (!BACKGROUND_FIELDS.includes(k)) fail(`Field "${k}" is not valid for the background image`);
  const b = { opacity: 1, repeat: false, ...current, ...(patch as Partial<BackgroundImage>) } as BackgroundImage;
  if (typeof b.file !== 'string' || !/^assets\/[^/\\]+$/.test(b.file) || b.file.includes('..')) fail('Invalid background file: add the image to the project first');
  for (const k of ['width', 'height', 'x', 'y', 'w', 'h', 'opacity'] as const) {
    if (typeof b[k] !== 'number' || !Number.isFinite(b[k])) fail(`Invalid value for "${k}" of the background`);
  }
  if (!(b.width > 0) || !(b.height > 0)) fail('Invalid background file size');
  if (!(b.w > 0) || !(b.h > 0)) fail('Background width and height must be positive');
  const span = (v: number) => Math.min(60000, Math.max(8, round(v)));
  const pos = (v: number) => Math.min(60000, Math.max(-60000, round(v)));
  return {
    file: b.file, width: Math.round(b.width), height: Math.round(b.height),
    x: pos(b.x), y: pos(b.y), w: span(b.w), h: span(b.h),
    opacity: Math.min(1, Math.max(0, round(b.opacity))), repeat: b.repeat === true,
  };
}

const isColor = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 40;

/** Keeps an optional number within its limits; removes it when it equals `empty`. */
function clampOptional(el: Record<string, unknown>, key: string, min: number, max: number, empty?: number, integer = false): void {
  const v = el[key];
  if (v === undefined) return;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`Invalid value for "${key}"`);
  const c = Math.min(max, Math.max(min, integer ? Math.round(v) : round(v)));
  if (c === empty) delete el[key];
  else el[key] = c;
}

function checkStroke(el: Record<string, unknown>): void {
  clampOptional(el, 'strokeWidth', 0, 400, 0);
  if (el.strokeColor !== undefined && !isColor(el.strokeColor)) fail('Invalid outline color');
}

function checkShadow(el: Record<string, unknown>, key: 'dropShadow' | 'textShadow'): void {
  if (el[key] === undefined) return;
  const d = el[key] as DropShadow;
  if (!d || typeof d !== 'object' || !isColor(d.color) || !Number.isFinite(d.blur) || !Number.isFinite(d.y)) fail('Invalid shadow');
  el[key] = { color: d.color, blur: Math.min(600, Math.max(0, round(d.blur))), y: Math.min(600, Math.max(-600, round(d.y))) };
}

function checkTilt(el: Record<string, unknown>): void {
  for (const k of ['tiltX', 'tiltY'] as const) {
    const v = el[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) fail('Invalid tilt');
    const t = Math.round(Math.min(MAX_TILT, Math.max(-MAX_TILT, v)) * 10) / 10;
    if (t === 0) delete el[k];
    else el[k] = t;
  }
}

function checkFlag(el: Record<string, unknown>, key: string): void {
  if (el[key] === undefined) return;
  if (typeof el[key] !== 'boolean') fail(`Invalid value for "${key}": use true or false`);
  if (!el[key]) delete el[key];
}

function normalizeElement(p: Project, el: Element): void {
  if (!(el.w > 0) || !(el.h > 0)) fail('Width and height must be positive');
  el.w = Math.max(4, round(el.w));
  el.h = Math.max(4, round(el.h));
  el.x = round(el.x);
  el.y = round(el.y);
  el.rotation = round(((el.rotation % 360) + 360) % 360);
  el.opacity = Math.min(1, Math.max(0, el.opacity ?? 1));
  if (el.group !== undefined && (typeof el.group !== 'string' || !el.group || el.group.length > 40)) fail('Invalid group');
  const raw = el as unknown as Record<string, unknown>;
  if (el.type === 'device') {
    // The phone height is always derived from the width.
    el.h = Math.round(el.w * deviceAspect(p, el.bezel, el.device, watchModelOf(el), watchBandOf(el)));
    if (el.watchModel !== undefined && !(el.watchModel in WATCH_MODELS)) fail('Invalid watch model');
    if (el.band !== undefined && !WATCH_BANDS.some((b) => b.id === el.band)) fail('Invalid watch band');
    if (el.watchFinish !== undefined && !WATCH_FINISHES[watchModelOf(el)].some((f) => f.id === el.watchFinish)) delete el.watchFinish;
    if (el.device !== undefined && el.device !== 'phone' && el.device !== 'watch') fail('Invalid device');
    if (el.scene && !p.scenes.includes(el.scene)) fail(`Unknown capture: ${el.scene}`);
    checkTilt(raw);
  }
  if (el.type === 'text') {
    if (!(el.fontSize > 0)) fail('Invalid text size');
    if (el.accentColor !== undefined && !isColor(el.accentColor)) fail('Invalid accent color');
    if (el.accentBackground !== undefined && !isColor(el.accentBackground)) fail('Invalid accent background color');
    for (const k of ['accentItalic', 'italic', 'autoFit']) checkFlag(raw, k);
    checkStroke(raw);
    checkShadow(raw, 'textShadow');
    if (el.highlight !== undefined) {
      const h = el.highlight;
      if (!h || typeof h !== 'object' || !isColor(h.color)) fail('Invalid line background: it needs at least {color}');
      const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, round(v))) : 0);
      el.highlight = { color: h.color, padX: n(h.padX, 400), padY: n(h.padY, 400), radius: n(h.radius, 400) };
    }
    clampOptional(raw, 'minFontSize', 8, 1200);
    if (el.minFontSize !== undefined && el.minFontSize > el.fontSize) el.minFontSize = el.fontSize;
  }
  if (el.type === 'image') {
    if (typeof el.file !== 'string' || !/^assets\/[^/\\]+$/.test(el.file)) fail('Invalid image file: add it to the project first');
    if (el.fit !== 'cover' && el.fit !== 'contain') el.fit = 'cover';
    if (!(el.radius >= 0)) el.radius = 0;
    checkShadow(raw, 'dropShadow');
    checkFlag(raw, 'flipX');
  }
  if (el.type === 'cutout') normalizeCutout(p, el, raw);
  if (el.type === 'shape') {
    checkFill(el.fill);
    if (el.shape !== undefined && !SHAPES.some((s) => s.id === el.shape)) fail(`Unknown shape: ${String(el.shape)}`);
    clampOptional(raw, 'points', 2, 40, undefined, true);
    clampOptional(raw, 'amount', 0, 100);
    clampOptional(raw, 'sweep', 5, 360);
    clampOptional(raw, 'blur', 0, 600, 0);
    checkStroke(raw);
    checkShadow(raw, 'dropShadow');
  }
  if (el.type === 'lens') {
    if (typeof el.scene !== 'string') fail('Invalid capture');
    if (el.scene && !p.scenes.includes(el.scene)) fail(`Unknown capture: ${el.scene}`);
    for (const k of ['focusX', 'focusY'] as const) {
      if (typeof el[k] !== 'number' || !Number.isFinite(el[k])) fail('Invalid lens point');
      el[k] = Math.round(Math.min(1, Math.max(0, el[k])) * 1000) / 1000;
    }
    if (typeof el.zoom !== 'number' || !Number.isFinite(el.zoom)) fail('Invalid zoom');
    el.zoom = Math.round(Math.min(12, Math.max(1, el.zoom)) * 100) / 100;
    if (!(el.radius >= 0)) el.radius = 0;
    el.shadow = !!el.shadow;
    checkStroke(raw);
  }
  if (el.type === 'graphic' && !GRAPHICS.some((g) => g.id === el.graphic)) fail(`Unknown graphic: ${el.graphic}`);
}

function normalizeCutout(p: Project, el: Extract<Element, { type: 'cutout' }>, raw: Record<string, unknown>): void {
  if (typeof el.scene !== 'string' || !el.scene) fail('A cutout needs a capture');
  if (!p.scenes.includes(el.scene)) fail(`Unknown capture: ${el.scene}`);
  if (el.anchor !== undefined && (typeof el.anchor !== 'string' || !isValidAnchorName(el.anchor))) fail('Invalid anchor name');
  clampOptional(raw, 'pad', 0, 0.2, 0);
  const rect = cleanRect({ x: el.sx, y: el.sy, w: el.sw, h: el.sh });
  if (!rect) fail('Invalid cutout box: sx, sy, sw, sh are fractions 0..1 of the capture');
  // With an anchor present in the source language, the saved box follows it.
  const src = cutoutSource(p, el, p.sourceLocale);
  const r = src.anchored ? src.rect : rect;
  el.sx = r.x; el.sy = r.y; el.sw = r.w; el.sh = r.h;
  el.h = Math.max(4, round(el.w * sourceAspect(p, el.scene, r, p.sourceLocale)));
  if (!(el.radius >= 0)) el.radius = 0;
  checkFlag(raw, 'ellipse');
  checkFlag(raw, 'allowSplit');
  checkStroke(raw);
  checkShadow(raw, 'dropShadow');
  checkTilt(raw);
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function cleanLayout(patch: Record<string, unknown>): LayoutPatch {
  const out: LayoutPatch = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!(LAYOUT_KEYS as readonly string[]).includes(k)) fail(`Field "${k}" is not valid for a single-language tweak: ${LAYOUT_KEYS.join(', ')}`);
    if (v === null || v === undefined) continue;
    if (k === 'hidden') {
      if (typeof v !== 'boolean') fail('hidden must be true or false');
      out.hidden = v;
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(`The value of "${k}" is not a number`);
    if ((k === 'w' || k === 'h' || k === 'fontSize') && !(v > 0)) fail(`"${k}" must be positive`);
    (out as Record<string, number>)[k] = k === 'rotation' ? round(((v % 360) + 360) % 360) : round(k === 'w' || k === 'h' ? Math.max(4, v) : v);
  }
  if (out.dx === 0) delete out.dx;
  if (out.dy === 0) delete out.dy;
  return out;
}

function cloneLayout(p: Project): Project['localeLayout'] {
  return p.localeLayout ? structuredClone(p.localeLayout) : undefined;
}

/** Removes the languages and elements left without tweaks. */
function pruneLayout(p: Project): void {
  if (!p.localeLayout) return;
  for (const [locale, byId] of Object.entries(p.localeLayout)) {
    for (const [id, patch] of Object.entries(byId)) if (!patch || Object.keys(patch).length === 0 || !p.elements.some((e) => e.id === id)) delete byId[id];
    if (Object.keys(byId).length === 0 || !p.locales.includes(locale)) delete p.localeLayout[locale];
  }
  if (Object.keys(p.localeLayout).length === 0) delete p.localeLayout;
}

function elementIndex(p: Project, id: string): number {
  const i = p.elements.findIndex((e) => e.id === id);
  if (i < 0) fail(`Element not found: ${id}`);
  return i;
}

function frameIndex(p: Project, id: string): number {
  const i = p.frames.findIndex((f) => f.id === id);
  if (i < 0) fail(`Image not found: ${id}`);
  return i;
}

function frameOfCenter(p: Project, el: Element): number {
  const step = formatOf(p).width + p.cropGap;
  const cx = el.x + el.w / 2;
  return Math.min(p.frames.length - 1, Math.max(0, Math.floor(cx / step)));
}

export function applyOp(input: Project, op: Op): OpResult {
  const p: Project = structuredClone(input);
  const inverse: Op[] = [];
  const keys: string[] = [];

  switch (op.op) {
    case 'project.update': {
      const old: ProjectPatch = {};
      const gapBefore = p.cropGap;
      const elementsBefore = structuredClone(p.elements);
      for (const [k, v] of Object.entries(op.patch) as [keyof ProjectPatch, never][]) {
        if (!['name', 'cropGap', 'background', 'backgroundImage', 'format', 'sourceLocale', 'acceptedIssues'].includes(k)) fail(`This field cannot be changed: ${k}`);
        keys.push(`project:${k}`);
        if (k === 'backgroundImage') {
          old.backgroundImage = p.backgroundImage ? structuredClone(p.backgroundImage) : null;
          if (v === null || v === undefined) delete p.backgroundImage;
          else p.backgroundImage = normalizeBackgroundImage(p.backgroundImage, v);
          continue;
        }
        (old as Record<string, unknown>)[k] = structuredClone(p[k]);
        (p as unknown as Record<string, unknown>)[k] = v;
      }
      if (typeof p.name !== 'string' || !p.name.trim()) fail('The project name is empty');
      if (p.acceptedIssues !== undefined && p.acceptedIssues !== null) {
        if (!Array.isArray(p.acceptedIssues) || p.acceptedIssues.some((k) => typeof k !== 'string' || k.length > 200)) fail('acceptedIssues must be a list of "code:element" keys');
        p.acceptedIssues = [...new Set(p.acceptedIssues)].slice(0, 500);
        if (p.acceptedIssues.length === 0) delete p.acceptedIssues;
      } else delete p.acceptedIssues;
      if (!FORMATS[p.format]) fail(`Unknown format: ${p.format}`);
      if (!(p.cropGap >= 0 && p.cropGap <= 2000)) fail('Invalid gap between images');
      const gapAfter = Math.round(p.cropGap);
      // Elements follow their own crop.
      p.cropGap = gapBefore;
      setCropGap(p, gapAfter);
      if (!p.locales.includes(p.sourceLocale)) fail('The source language must be one of the project languages');
      checkFill(p.background);
      // Changing only "repeat" changes the reference box: the background fills it again.
      const bgPatch = op.patch.backgroundImage;
      const bgNow = p.backgroundImage;
      if (bgPatch && bgNow && input.backgroundImage && bgNow.repeat !== input.backgroundImage.repeat && !(['x', 'y', 'w', 'h'] as const).some((k) => k in bgPatch)) {
        p.backgroundImage = { ...bgNow, ...fitBackground(bgNow, backgroundTarget(p, bgNow.repeat), 'cover') };
      }
      if ('format' in op.patch || 'cropGap' in op.patch) {
        // The crop coordinates change: whole structure.
        keys.push('*');
        if ('format' in op.patch) for (const el of p.elements) normalizeElement(p, el);
      }
      inverse.push({ op: 'project.update', patch: old });
      if (gapAfter !== gapBefore) inverse.push({ op: 'restore', patch: { elements: elementsBefore } });
      break;
    }

    case 'frame.add': {
      if (!op.frame?.id || p.frames.some((f) => f.id === op.frame.id)) fail('Invalid image ID');
      if (p.frames.length >= 10) fail('The App Store accepts at most 10 images');
      const index = Math.min(p.frames.length, Math.max(0, op.index ?? p.frames.length));
      const step = formatOf(p).width + p.cropGap;
      const before = { frames: structuredClone(p.frames), elements: structuredClone(p.elements) };
      for (const el of p.elements) if (frameOfCenter(p, el) >= index && index < p.frames.length) el.x = round(el.x + step);
      p.frames.splice(index, 0, { id: op.frame.id, name: op.frame.name || `Image ${p.frames.length + 1}` });
      inverse.push({ op: 'restore', patch: before });
      keys.push('*');
      break;
    }

    case 'frame.remove': {
      const index = frameIndex(p, op.id);
      if (p.frames.length <= 1) fail('At least one image is needed');
      const before = { frames: structuredClone(p.frames), elements: structuredClone(p.elements), texts: structuredClone(p.texts), localeLayout: cloneLayout(p) ?? null };
      const step = formatOf(p).width + p.cropGap;
      const removed = new Set<string>();
      for (const el of p.elements) {
        const fi = frameOfCenter(p, el);
        if (fi === index) removed.add(el.id);
        else if (fi > index) el.x = round(el.x - step);
      }
      p.elements = p.elements.filter((e) => !removed.has(e.id));
      for (const loc of Object.keys(p.texts)) for (const id of removed) delete p.texts[loc][id];
      p.frames.splice(index, 1);
      pruneLayout(p);
      inverse.push({ op: 'restore', patch: before as unknown as Partial<Project> });
      keys.push('*');
      break;
    }

    case 'frame.update': {
      const f = p.frames[frameIndex(p, op.id)];
      inverse.push({ op: 'frame.update', id: op.id, patch: { name: f.name } });
      f.name = String(op.patch.name ?? '').slice(0, 60);
      keys.push(`frame:${op.id}`);
      break;
    }

    case 'frame.move': {
      const from = frameIndex(p, op.id);
      const to = Math.min(p.frames.length - 1, Math.max(0, op.index));
      const before = { frames: structuredClone(p.frames), elements: structuredClone(p.elements) };
      const step = formatOf(p).width + p.cropGap;
      const owner = p.elements.map((el) => frameOfCenter(p, el));
      const order = p.frames.map((_, i) => i);
      order.splice(to, 0, order.splice(from, 1)[0]);
      const newIndexOf = new Map(order.map((oldIndex, newIndex) => [oldIndex, newIndex]));
      p.elements.forEach((el, i) => {
        el.x = round(el.x + (newIndexOf.get(owner[i])! - owner[i]) * step);
      });
      p.frames.splice(to, 0, p.frames.splice(from, 1)[0]);
      inverse.push({ op: 'restore', patch: before });
      keys.push('*');
      break;
    }

    case 'locale.add': {
      if (!isValidLocale(op.locale)) fail(`Invalid language code: ${op.locale}`);
      if (p.locales.includes(op.locale)) fail(`Language already in the project: ${op.locale}`);
      p.locales.push(op.locale);
      // Titles start from the source: the checks report them as still to be translated.
      p.texts[op.locale] = { ...(p.texts[p.sourceLocale] ?? {}) };
      p.captures[op.locale] = p.captures[op.locale] ?? {};
      inverse.push({ op: 'locale.remove', locale: op.locale });
      keys.push('locales');
      break;
    }

    case 'locale.remove': {
      if (!p.locales.includes(op.locale)) fail(`Language not in the project: ${op.locale}`);
      if (op.locale === p.sourceLocale) fail('The source language cannot be removed');
      const before = { locales: [...p.locales], texts: structuredClone(p.texts), captures: structuredClone(p.captures), localeLayout: cloneLayout(p) ?? null };
      p.locales = p.locales.filter((l) => l !== op.locale);
      delete p.texts[op.locale];
      delete p.captures[op.locale];
      pruneLayout(p);
      inverse.push({ op: 'restore', patch: before as unknown as Partial<Project> });
      keys.push('*');
      break;
    }

    case 'scene.add': {
      if (!isValidSceneName(op.scene)) fail('Invalid capture name: use lowercase letters, digits, "-" or "_"');
      if (p.scenes.includes(op.scene)) fail(`Capture already in the project: ${op.scene}`);
      p.scenes.push(op.scene);
      inverse.push({ op: 'scene.remove', scene: op.scene });
      keys.push('scenes');
      break;
    }

    case 'scene.remove': {
      if (!p.scenes.includes(op.scene)) fail(`Capture not in the project: ${op.scene}`);
      if (p.elements.some((e) => (e.type === 'device' || e.type === 'lens' || e.type === 'cutout') && e.scene === op.scene)) fail(`The capture "${op.scene}" is used by an element`);
      const before = { scenes: [...p.scenes], captures: structuredClone(p.captures) };
      p.scenes = p.scenes.filter((s) => s !== op.scene);
      for (const loc of Object.keys(p.captures)) delete p.captures[loc][op.scene];
      inverse.push({ op: 'restore', patch: before });
      keys.push('*');
      break;
    }

    case 'element.add': {
      const el = structuredClone(op.element);
      if (!el?.id || p.elements.some((e) => e.id === el.id)) fail('Invalid element ID');
      if (!(ELEMENT_TYPES as readonly string[]).includes(el.type)) fail(`Invalid element type: use ${ELEMENT_TYPES.join(', ')}`);
      normalizeElement(p, el);
      const index = Math.min(p.elements.length, Math.max(0, op.index ?? p.elements.length));
      p.elements.splice(index, 0, el);
      if (el.type === 'text') {
        for (const loc of p.locales) {
          p.texts[loc] = p.texts[loc] ?? {};
          p.texts[loc][el.id] = op.texts?.[loc] ?? op.texts?.[p.sourceLocale] ?? '';
        }
      }
      inverse.push({ op: 'element.remove', id: el.id });
      keys.push(`el:${el.id}`, 'order');
      break;
    }

    case 'element.remove': {
      const index = elementIndex(p, op.id);
      const el = p.elements[index];
      const texts: Record<string, string> = {};
      for (const loc of Object.keys(p.texts)) {
        if (op.id in p.texts[loc]) texts[loc] = p.texts[loc][op.id];
        delete p.texts[loc][op.id];
      }
      p.elements.splice(index, 1);
      inverse.push({ op: 'element.add', element: el, index, texts });
      if (p.localeLayout) {
        for (const [locale, byId] of Object.entries(p.localeLayout)) {
          if (!byId[op.id]) continue;
          inverse.push({ op: 'layout.set', locale, id: op.id, patch: byId[op.id] as Record<string, number | boolean> });
          delete byId[op.id];
        }
        pruneLayout(p);
      }
      keys.push(`el:${op.id}`, 'order');
      break;
    }

    case 'element.update': {
      const el = p.elements[elementIndex(p, op.id)] as unknown as Record<string, unknown>;
      const allowed = [...ELEMENT_FIELDS.common, ...ELEMENT_FIELDS[el.type as string]];
      const old: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(op.patch)) {
        if (!allowed.includes(k)) fail(`Field "${k}" is not valid for an element of type ${el.type}`);
        if (NUMERIC.has(k) && !(v === null && OPTIONAL.has(k)) && (typeof v !== 'number' || !Number.isFinite(v))) fail(`The value of "${k}" is not a number`);
        // null removes an optional field; the inverse uses null to restore its absence.
        old[k] = el[k] === undefined ? null : structuredClone(el[k]);
        if (v === null || v === undefined) {
          if (!OPTIONAL.has(k)) fail(`Field "${k}" cannot be empty`);
          delete el[k];
        } else el[k] = v;
        keys.push(`el:${op.id}:${k}`);
      }
      if (el.type === 'device' && !('h' in old)) old.h = (input.elements.find((e) => e.id === op.id) as Element).h;
      normalizeElement(p, el as unknown as Element);
      inverse.push({ op: 'element.update', id: op.id, patch: old });
      break;
    }

    case 'element.move': {
      const from = elementIndex(p, op.id);
      const to = Math.min(p.elements.length - 1, Math.max(0, op.index));
      p.elements.splice(to, 0, p.elements.splice(from, 1)[0]);
      inverse.push({ op: 'element.move', id: op.id, index: from });
      keys.push('order');
      break;
    }

    case 'text.set': {
      const el = p.elements[elementIndex(p, op.id)];
      if (el.type !== 'text') fail('The element is not a text');
      if (!p.locales.includes(op.locale)) fail(`Language not in the project: ${op.locale}`);
      if (typeof op.text !== 'string') fail('Invalid text');
      p.texts[op.locale] = p.texts[op.locale] ?? {};
      inverse.push({ op: 'text.set', id: op.id, locale: op.locale, text: p.texts[op.locale][op.id] ?? '' });
      p.texts[op.locale][op.id] = op.text;
      keys.push(`text:${op.id}:${op.locale}`);
      break;
    }

    case 'capture.set': {
      if (!p.locales.includes(op.locale)) fail(`Language not in the project: ${op.locale}`);
      if (!p.scenes.includes(op.scene)) fail(`Capture not in the project: ${op.scene}`);
      p.captures[op.locale] = p.captures[op.locale] ?? {};
      inverse.push({ op: 'capture.set', locale: op.locale, scene: op.scene, info: p.captures[op.locale][op.scene] ?? null });
      if (op.info) p.captures[op.locale][op.scene] = op.info;
      else delete p.captures[op.locale][op.scene];
      keys.push(`capture:${op.locale}:${op.scene}`);
      break;
    }

    case 'capture.anchors': {
      const info = p.captures[op.locale]?.[op.scene];
      if (!info) fail(`No capture ${op.locale}/${op.scene}: add it before setting anchors`);
      if (!op.anchors || typeof op.anchors !== 'object') fail('Invalid anchors');
      inverse.push({ op: 'capture.set', locale: op.locale, scene: op.scene, info: structuredClone(info) });
      const next: Record<string, SourceRect> = op.merge ? { ...(info.anchors ?? {}) } : {};
      for (const [name, rect] of Object.entries(op.anchors)) {
        if (!isValidAnchorName(name)) fail(`Invalid anchor name: "${name}" (letters, digits, . _ - :)`);
        if (rect === null) {
          delete next[name];
          continue;
        }
        const r = cleanRect(rect);
        if (!r) fail(`Invalid box for the anchor "${name}": x, y, w, h as fractions 0..1`);
        next[name] = r;
      }
      if (Object.keys(next).length) info.anchors = next;
      else delete info.anchors;
      keys.push(`capture:${op.locale}:${op.scene}`);
      break;
    }

    case 'layout.set': {
      if (!p.locales.includes(op.locale)) fail(`Language not in the project: ${op.locale}`);
      if (op.locale === p.sourceLocale) fail('The source language uses the shared layout: change the element without choosing a language');
      elementIndex(p, op.id);
      if (!op.patch || typeof op.patch !== 'object') fail('Invalid tweak');
      p.localeLayout = p.localeLayout ?? {};
      const byId = (p.localeLayout[op.locale] = p.localeLayout[op.locale] ?? {});
      const old = byId[op.id] ? structuredClone(byId[op.id]) : undefined;
      const merged: Record<string, unknown> = { ...(old ?? {}) };
      for (const [k, v] of Object.entries(op.patch)) {
        if (v === null) delete merged[k];
        else merged[k] = v;
      }
      byId[op.id] = cleanLayout(merged);
      const restore: Record<string, number | boolean | null> = Object.fromEntries(LAYOUT_KEYS.map((k) => [k, (old as Record<string, number | boolean> | undefined)?.[k] ?? null]));
      inverse.push({ op: 'layout.set', locale: op.locale, id: op.id, patch: restore });
      pruneLayout(p);
      keys.push(`layout:${op.locale}:${op.id}`);
      break;
    }

    case 'layout.clear': {
      elementIndex(p, op.id);
      for (const [locale, byId] of Object.entries(p.localeLayout ?? {})) {
        if (op.locale && locale !== op.locale) continue;
        if (!byId[op.id]) continue;
        inverse.push({ op: 'layout.set', locale, id: op.id, patch: byId[op.id] as Record<string, number | boolean> });
        delete byId[op.id];
        keys.push(`layout:${locale}:${op.id}`);
      }
      pruneLayout(p);
      break;
    }

    case 'font.add': {
      if (!op.font?.family || !op.font.file) fail('Invalid font');
      p.fonts = p.fonts.filter((f) => f.family !== op.font.family);
      p.fonts.push(op.font);
      inverse.push({ op: 'font.remove', family: op.font.family });
      keys.push('fonts');
      break;
    }

    case 'font.remove': {
      const f = p.fonts.find((x) => x.family === op.family);
      if (!f) fail('Font not in the project');
      p.fonts = p.fonts.filter((x) => x.family !== op.family);
      inverse.push({ op: 'font.add', font: f });
      keys.push('fonts');
      break;
    }

    case 'restore': {
      const allowed = ['frames', 'elements', 'texts', 'captures', 'locales', 'scenes', 'localeLayout'];
      const before: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(op.patch)) {
        if (!allowed.includes(k)) fail(`This field cannot be restored: ${k}`);
        const current = (p as unknown as Record<string, unknown>)[k];
        before[k] = current === undefined ? null : structuredClone(current);
        // null restores the absence of an optional field (localeLayout).
        if (v === null && k === 'localeLayout') delete p.localeLayout;
        else (p as unknown as Record<string, unknown>)[k] = structuredClone(v);
      }
      inverse.push({ op: 'restore', patch: before as Partial<Project> });
      keys.push('*');
      break;
    }

    default:
      fail(`Unknown operation: ${(op as { op: string }).op}`);
  }

  // A background that filled its box keeps filling it when the box changes. The
  // inverse, applied last, puts the previous one back.
  const bg = input.backgroundImage;
  const explicit = op.op === 'project.update' && 'backgroundImage' in op.patch;
  if (bg && p.backgroundImage && !explicit) {
    const next = refitBackground(p.backgroundImage, backgroundTarget(input, bg.repeat), backgroundTarget(p, bg.repeat));
    if (next !== p.backgroundImage) {
      p.backgroundImage = next;
      inverse.push({ op: 'project.update', patch: { backgroundImage: structuredClone(bg) } });
      keys.push('project:backgroundImage');
    }
  }

  return { project: p, inverse, keys };
}

export function applyOps(project: Project, ops: Op[]): OpResult {
  let current = project;
  const inverse: Op[] = [];
  const keys: string[] = [];
  for (const op of ops) {
    const r = applyOp(current, op);
    current = r.project;
    inverse.unshift(...r.inverse);
    keys.push(...r.keys);
  }
  return { project: current, inverse, keys };
}
