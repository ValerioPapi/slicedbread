// Quality checks beyond the ones that block the export: readability, overlaps,
// consistency between images, contrast measured on the pixels.
// They are warnings: they help an agent (or a person) understand whether the
// screenshot works, without forbidding deliberate choices. A reviewed warning is
// accepted with Project.acceptedIssues and does not come back.

import type { Issue, TextMeasure } from './checks.ts';
import { msg } from './messages.ts';
import { pointOnDevice } from './cutout.ts';
import { DeviceElement, Project, TextElement, formatOf, frameX } from './model.ts';
import { resolveForLocale } from './resolve.ts';

/**
 * Minimum font size as a fraction of the format width. On the app page on iPhone an
 * image is about 250 points wide (1320 px → ×0.19), in search results about 115
 * (×0.087): any text below 2.6% stays under 7 points on the page, a title below 5.5%
 * stays under 6 points in search.
 */
export const MIN_TEXT_RATIO = 0.026;
export const MIN_HEADLINE_RATIO = 0.055;
/** Minimum contrast between text and background (WCAG for large text). */
export const MIN_CONTRAST = 3;

type Rect = { x: number; y: number; w: number; h: number };

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function inside(pt: [number, number], quad: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = quad.length - 1; i < quad.length; j = i++) {
    const [xi, yi] = quad[i], [xj, yj] = quad[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The screen of a device as a quadrilateral in the composition (with rotation and tilt). */
export function screenQuad(p: Project, d: DeviceElement): [number, number][] {
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => pointOnDevice(p, d, u, v));
}

function rectHitsQuad(r: Rect, quad: [number, number][]): boolean {
  const pts: [number, number][] = [];
  for (const fx of [0, 0.25, 0.5, 0.75, 1]) for (const fy of [0, 0.5, 1]) pts.push([r.x + fx * r.w, r.y + fy * r.h]);
  if (pts.some((pt) => inside(pt, quad))) return true;
  return quad.some(([x, y]) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

/** Warnings on the layout of the texts measured in one language. */
export function layoutChecks(p: Project, locale: string, measures: TextMeasure[]): Issue[] {
  const issues: Issue[] = [];
  const view = resolveForLocale(p, locale);
  const fmt = formatOf(p);
  const byId = new Map(view.elements.map((e, i) => [e.id, { el: e, z: i }]));
  const texts = measures
    .map((m) => ({ m, info: byId.get(m.elementId) }))
    .filter((t): t is { m: TextMeasure; info: { el: TextElement; z: number } } => !!t.info && t.info.el.type === 'text' && !t.info.el.hidden && t.m.lines.some((l) => l.w > 1));
  const devices = view.elements
    .map((el, z) => ({ el, z }))
    .filter((d): d is { el: DeviceElement; z: number } => d.el.type === 'device' && d.el.device !== 'watch' && !d.el.hidden && !!d.el.scene);

  // The largest text of each image is its title. A figure on its own
  // ("$250", "4.9", "1") is a highlighted number, not a title.
  const words = p.texts[locale] ?? {};
  const hasLetters = (id: string) => /\p{L}/u.test((words[id] ?? '').replace(/:[a-z0-9-]+:/g, ''));
  const heads: { el: TextElement; size: number; frame: number }[] = [];
  for (let f = 0; f < p.frames.length; f++) {
    const x0 = frameX(p, f), x1 = x0 + fmt.width;
    const inFrame = texts.filter(({ info }) => {
      const cx = info.el.x + info.el.w / 2;
      return cx >= x0 && cx < x1 && hasLetters(info.el.id);
    });
    if (!inFrame.length) continue;
    const top = inFrame.reduce((best, t) => (t.info.el.fontSize > best.info.el.fontSize ? t : best));
    heads.push({ el: top.info.el, size: top.m.fontSize ?? top.info.el.fontSize, frame: f });
  }
  const headIds = new Set(heads.map((h) => h.el.id));

  for (const { m, info } of texts) {
    const el = info.el;
    const size = m.fontSize ?? el.fontSize;
    if (headIds.has(el.id) && size < fmt.width * MIN_HEADLINE_RATIO) {
      issues.push({
        severity: 'warning', code: 'text-small', locale, elementId: el.id,
        ...msg('The title "{element}" in {lang} is {size} px: in search results, where the image is about 115 points wide, it can’t be read. At least {min} px; usually between {low} and {high} px.', {
          element: el.name, lang: locale, size: Math.round(size), min: Math.round(fmt.width * MIN_HEADLINE_RATIO), low: Math.round(fmt.width * 0.07), high: Math.round(fmt.width * 0.1),
        }),
      });
    } else if (size < fmt.width * MIN_TEXT_RATIO) {
      issues.push({
        severity: 'warning', code: 'text-small', locale, elementId: el.id,
        ...msg('The text "{element}" in {lang} is {size} px: even on the product page it stays under 7 points. At least {min} px, or remove it.', { element: el.name, lang: locale, size: Math.round(size), min: Math.round(fmt.width * MIN_TEXT_RATIO) }),
      });
    }
    if (el.autoFit && m.fontSize && m.fontSize < el.fontSize * 0.85) {
      issues.push({
        severity: 'warning', code: 'text-autofit', locale, elementId: el.id,
        ...msg('In {lang} the text "{element}" was shrunk to {size} px (set to {set}) to fit: consider a shorter translation or a tweak for this language only.', { lang: locale, element: el.name, size: Math.round(m.fontSize), set: el.fontSize }),
      });
    }
    for (const d of devices) {
      if (d.z > info.z) continue;
      const quad = screenQuad(view, d.el);
      if (m.lines.some((l) => l.w > 1 && rectHitsQuad(l, quad))) {
        issues.push({
          severity: 'warning', code: 'text-over-screen', locale, elementId: el.id,
          ...msg('The text "{element}" in {lang} covers the screen of "{device}": it hides the app. If it’s intended (a sticker on the edge) accept the warning, otherwise move it.', { element: el.name, lang: locale, device: d.el.name }),
        });
        break;
      }
    }
  }

  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j];
      let area = 0;
      for (const la of a.m.lines) for (const lb of b.m.lines) area += overlap(la, lb);
      if (area > 16) {
        const top = a.info.z > b.info.z ? a : b, under = top === a ? b : a;
        issues.push({
          severity: 'warning', code: 'text-overlap', locale, elementId: top.info.el.id,
          ...msg('In {lang} the text "{element}" overlaps "{other}".', { lang: locale, element: top.info.el.name, other: under.info.el.name }),
        });
      }
    }
  }

  // Consistency: titles of very different sizes between images look off.
  if (heads.length > 1) {
    const max = Math.max(...heads.map((h) => h.size));
    for (const h of heads) {
      if (h.size < max / 1.25) {
        issues.push({
          severity: 'warning', code: 'headline-size', locale, elementId: h.el.id, frame: h.frame,
          ...msg('In {lang} the title of image {frame} ("{element}", {size} px) is much smaller than the largest one ({max} px): in the gallery, titles of different sizes look messy.', { lang: locale, frame: h.frame + 1, element: h.el.name, size: Math.round(h.size), max: Math.round(max) }),
        });
      }
    }
  }
  return issues;
}

// ---------------------------------------------------------------- Contrast

export interface Pixels {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function hexRgb(color: string): [number, number, number, number] | null {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1];
}

/** Luminance of the background pixels inside a box (composition coordinates), sampled. */
function sampleLuminance(px: Pixels, r: Rect, scale: number): number[] {
  const x0 = Math.max(0, Math.floor(r.x * scale)), x1 = Math.min(px.width, Math.ceil((r.x + r.w) * scale));
  const y0 = Math.max(0, Math.floor(r.y * scale)), y1 = Math.min(px.height, Math.ceil((r.y + r.h) * scale));
  if (x1 <= x0 || y1 <= y0) return [];
  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 600)));
  const out: number[] = [];
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * px.width + x) * px.channels;
      out.push(luminance(px.data[i], px.data[i + 1], px.data[i + 2]));
    }
  }
  return out;
}

/**
 * Contrast between the color of each text and the background it really has behind
 * it, measured on a capture of the composition without texts. It looks at the worst
 * case between the darkest 10% and the lightest 10% of the background: on an uneven
 * photo, one wrong area is enough to make the text unreadable.
 */
export function contrastChecks(p: Project, locale: string, measures: TextMeasure[], px: Pixels, scale: number): Issue[] {
  const issues: Issue[] = [];
  const view = resolveForLocale(p, locale);
  for (const m of measures) {
    const el = view.elements.find((e) => e.id === m.elementId);
    if (!el || el.type !== 'text' || el.hidden) continue;
    if (el.strokeWidth && el.strokeColor) continue;
    const fg = hexRgb(el.color);
    if (!fg) continue;
    const lt = luminance(fg[0], fg[1], fg[2]);
    let worst = Infinity;
    const hl = el.highlight && hexRgb(el.highlight.color);
    if (hl && hl[3] > 0.9) worst = contrastRatio(lt, luminance(hl[0], hl[1], hl[2]));
    else {
      const all: number[] = [];
      for (const l of m.lines) if (l.w > 1) all.push(...sampleLuminance(px, l, scale));
      if (all.length < 4) continue;
      all.sort((a, b) => a - b);
      const lo = all[Math.floor(all.length * 0.1)], hi = all[Math.floor(all.length * 0.9)];
      worst = Math.min(contrastRatio(lt, lo), contrastRatio(lt, hi));
    }
    const min = el.textShadow ? 2 : MIN_CONTRAST;
    if (worst < min) {
      issues.push({
        severity: 'warning', code: 'text-contrast', locale, elementId: el.id,
        ...msg('The text "{element}" in {lang} has low contrast with the background behind it ({ratio}:1, needs at least {min}:1): change its color, add a line background or a shadow, or move it to a more even area.', { element: el.name, lang: locale, ratio: Math.round(worst * 10) / 10, min }),
      });
    }
  }
  return issues;
}

// ---------------------------------------------------------------- Accepted warnings

export function issueKey(i: Pick<Issue, 'code' | 'elementId' | 'locale'>): string {
  return [i.code, i.elementId ?? '', i.locale ?? ''].join(':');
}

/**
 * Errors that a person can confirm, because the check cannot know how things are:
 * the app is not translated, the template's figure happens to be true.
 */
export const CONFIRMABLE_ERRORS: Issue['code'][] = ['capture-duplicate', 'text-placeholder'];

export function canAccept(i: Pick<Issue, 'code' | 'severity'>): boolean {
  return i.severity === 'warning' || CONFIRMABLE_ERRORS.includes(i.code);
}

/**
 * Adds its key to each warning and removes the ones accepted in the project
 * (for one language with "code:element:language", for all with "code:element").
 * "capture-duplicate" on its own applies to all captures: the app is not translated.
 * The other errors cannot be accepted.
 */
export function applyAccepted(p: Project, issues: Issue[]): Issue[] {
  const accepted = new Set(p.acceptedIssues ?? []);
  return issues
    .map((i) => ({ ...i, key: issueKey(i) }))
    .filter((i) => !canAccept(i) || !(accepted.has(i.key) || accepted.has(`${i.code}:${i.elementId ?? ''}`) || (i.code === 'capture-duplicate' && accepted.has(i.code))));
}
