// Background image: it sits below all the layers and above the background color.
// It is not an element: it does not appear among the reorderable layers, and on the
// canvas it moves only in its own mode, so it does not steal clicks from the layers.

import { BackgroundImage, Project, canvasSize, formatOf } from './model.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Above this enlargement of the file, the export may look grainy. */
export const BACKGROUND_SOFT_SCALE = 1.5;

/**
 * Box the background refers to: the whole composition, or the first image when
 * the background repeats behind every screenshot.
 */
export function backgroundTarget(p: Project, repeat: boolean): Rect {
  if (repeat) {
    const f = formatOf(p);
    return { x: 0, y: 0, w: f.width, h: f.height };
  }
  const s = canvasSize(p);
  return { x: 0, y: 0, w: s.width, h: s.height };
}

/** Centers the image in the box: `cover` fills it, `contain` shows the whole image. */
export function fitBackground(natural: { width: number; height: number }, target: Rect, mode: 'cover' | 'contain'): Rect {
  const sx = target.w / natural.width;
  const sy = target.h / natural.height;
  const scale = mode === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
  const w = Math.round(natural.width * scale);
  const h = Math.round(natural.height * scale);
  return { x: Math.round(target.x + (target.w - w) / 2), y: Math.round(target.y + (target.h - h) / 2), w, h };
}

export function coversTarget(b: Rect, target: Rect): boolean {
  const e = 0.5;
  return b.x <= target.x + e && b.y <= target.y + e && b.x + b.w >= target.x + target.w - e && b.y + b.h >= target.y + target.h - e;
}

/**
 * Background for a file just chosen. A portrait photo sits behind every
 * screenshot; a landscape one spans the whole composition.
 */
export function newBackgroundImage(p: Project, file: string, natural: { width: number; height: number }, repeat?: boolean): BackgroundImage {
  const each = repeat ?? (p.frames.length > 1 && natural.height >= natural.width);
  return { file, width: Math.round(natural.width), height: Math.round(natural.height), ...fitBackground(natural, backgroundTarget(p, each), 'cover'), opacity: 1, repeat: each };
}

/**
 * When the box changes (image added, gap, format), a background that filled it
 * fills it again: it grows just enough and stays centered on the same point, in
 * proportion.
 */
export function refitBackground(b: BackgroundImage, before: Rect, after: Rect): BackgroundImage {
  if (!coversTarget(b, before) || coversTarget(b, after)) return b;
  const k = Math.max(after.w / b.w, after.h / b.h, 1);
  const w = Math.ceil(b.w * k);
  const h = Math.ceil(b.h * k);
  const cx = after.x + ((b.x + b.w / 2 - before.x) / before.w) * after.w;
  const cy = after.y + ((b.y + b.h / 2 - before.y) / before.h) * after.h;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    ...b,
    w,
    h,
    x: Math.round(clamp(cx - w / 2, after.x + after.w - w, after.x)),
    y: Math.round(clamp(cy - h / 2, after.y + after.h - h, after.y)),
  };
}

/** How many times larger than the file the image is shown. */
export function backgroundScale(b: BackgroundImage): number {
  return Math.max(b.w / b.width, b.h / b.height);
}
