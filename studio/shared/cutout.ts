// Cutouts of a capture (CutoutElement) and anchors: which part of the capture to
// show in each language, how tall the piece is, and where the same piece sits on
// the screen of a phone in the composition.

import { t } from './i18n.ts';
import {
  CaptureInfo, CutoutElement, DEVICE_BEZEL_RATIO, DeviceElement, Element, Project, SourceRect, formatOf, newId,
} from './model.ts';
import { camera, project as projectPoint } from './solid.ts';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Pixel size of the capture in that language, otherwise of the source, otherwise of the format. */
export function captureSize(p: Project, scene: string, locale: string): { width: number; height: number } {
  const cap = p.captures[locale]?.[scene] ?? p.captures[p.sourceLocale]?.[scene];
  if (cap && cap.width > 0 && cap.height > 0) return { width: cap.width, height: cap.height };
  const f = formatOf(p);
  return { width: f.width, height: f.height };
}

/** Grows a box by `pad` (fraction of the width) on every side, staying inside the capture. */
export function padRect(rect: SourceRect, pad: number, size: { width: number; height: number }): SourceRect {
  if (!pad) return rect;
  const px = pad;
  const py = (pad * size.width) / size.height;
  const x = clamp01(rect.x - px), y = clamp01(rect.y - py);
  return { x, y, w: clamp01(rect.x + rect.w + px) - x, h: clamp01(rect.y + rect.h + py) - y };
}

export interface ResolvedSource {
  rect: SourceRect;
  /** The box comes from this language's anchor. */
  anchored: boolean;
  /** An anchor is set but this language's capture does not have it: the saved box is used. */
  anchorMissing: boolean;
}

export function cutoutSource(p: Project, el: Pick<CutoutElement, 'scene' | 'sx' | 'sy' | 'sw' | 'sh' | 'anchor' | 'pad'>, locale: string): ResolvedSource {
  const stored = { x: el.sx, y: el.sy, w: el.sw, h: el.sh };
  if (!el.anchor) return { rect: stored, anchored: false, anchorMissing: false };
  const cap = p.captures[locale]?.[el.scene];
  const a = cap?.anchors?.[el.anchor];
  if (!a) return { rect: stored, anchored: false, anchorMissing: !!cap };
  return { rect: padRect(a, el.pad ?? 0, captureSize(p, el.scene, locale)), anchored: true, anchorMissing: false };
}

/** Height/width in pixels of the piece of capture. */
export function sourceAspect(p: Project, scene: string, rect: SourceRect, locale: string): number {
  const size = captureSize(p, scene, locale);
  return (rect.h * size.height) / Math.max(1e-6, rect.w * size.width);
}

/**
 * Box of the cutout in one language: the width is the element's, the height
 * follows the proportions of that language's piece, and the center stays where it
 * is. So a card that is taller in German grows above and below, without being cut.
 */
export function cutoutBox(p: Project, el: CutoutElement, locale: string): { x: number; y: number; w: number; h: number } {
  const src = cutoutSource(p, el, locale);
  const h = Math.round(el.w * sourceAspect(p, el.scene, src.rect, locale) * 100) / 100;
  const cy = el.y + el.h / 2;
  return { x: el.x, y: Math.round((cy - h / 2) * 100) / 100, w: el.w, h };
}

/** Normalizes a source box: inside the capture and no smaller than 1%. */
export function cleanRect(r: Partial<SourceRect> | undefined): SourceRect | null {
  if (!r || typeof r !== 'object') return null;
  const vals = [r.x, r.y, r.w, r.h];
  if (vals.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  const x = clamp01(r.x!), y = clamp01(r.y!);
  const w = Math.max(0.01, Math.min(1 - x, r.w!)), h = Math.max(0.01, Math.min(1 - y, r.h!));
  if (x > 0.99 || y > 0.99) return null;
  return { x: r4(x), y: r4(y), w: r4(w), h: r4(h) };
}

const ANCHOR_NAME = /^[A-Za-z0-9][\w.\-:]{0,79}$/;

export function isValidAnchorName(name: string): boolean {
  return ANCHOR_NAME.test(name);
}

/**
 * Anchors read from a UI test file. Accepts:
 *   { "anchors": { "name": {x,y,w,h} }, "space": {width,height} }   in points, with the screen space
 *   { "anchors": { "name": {x,y,w,h} } }                             in fractions 0..1
 *   { "name": {x,y,w,h} }                                            in fractions 0..1
 * Also "width"/"height" instead of "w"/"h".
 */
export function parseAnchors(json: unknown): { anchors: Record<string, SourceRect>; skipped: string[] } {
  const root = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const list = (root.anchors && typeof root.anchors === 'object' ? root.anchors : root) as Record<string, unknown>;
  const space = root.space as { width?: number; height?: number } | undefined;
  const sw = space && space.width! > 0 ? space.width! : 1;
  const sh = space && space.height! > 0 ? space.height! : 1;
  const anchors: Record<string, SourceRect> = {};
  const skipped: string[] = [];
  for (const [name, raw] of Object.entries(list)) {
    if (name === 'space') continue;
    const v = raw as Record<string, number> | null;
    const rect = v && cleanRect({ x: v.x / sw, y: v.y / sh, w: (v.w ?? v.width) / sw, h: (v.h ?? v.height) / sh });
    if (!isValidAnchorName(name) || !rect || (sw === 1 && [v!.x, v!.y].some((n) => n > 1.001))) skipped.push(name);
    else anchors[name] = rect;
  }
  return { anchors, skipped };
}

/** Anchors shared by all the languages that have the capture: the ones useful for a cutout. */
export function sharedAnchors(p: Project, scene: string): { name: string; locales: string[] }[] {
  const names = new Map<string, string[]>();
  for (const locale of p.locales) {
    const cap: CaptureInfo | undefined = p.captures[locale]?.[scene];
    for (const name of Object.keys(cap?.anchors ?? {})) names.set(name, [...(names.get(name) ?? []), locale]);
  }
  return [...names.entries()].map(([name, locales]) => ({ name, locales })).sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- Lifting from the phone

/** Phone screen in the element's own coordinates (before rotation and tilt). */
export function deviceScreenRect(p: Project, el: DeviceElement): { x: number; y: number; w: number; h: number } {
  const f = formatOf(p);
  const hasBezel = el.bezel !== 'none';
  const w = hasBezel ? el.w / (1 + 2 * DEVICE_BEZEL_RATIO) : el.w;
  const b = hasBezel ? w * DEVICE_BEZEL_RATIO : 0;
  return { x: b, y: b, w, h: (w * f.height) / f.width };
}

/** Where a point of the capture (fractions) appears on the phone screen, in composition coordinates. */
export function pointOnDevice(p: Project, el: DeviceElement, fx: number, fy: number): [number, number] {
  const s = deviceScreenRect(p, el);
  const cam = camera(el.w, el.h, el.rotation, el.tiltX ?? 0, el.tiltY ?? 0);
  const [x, y] = projectPoint(cam, [s.x + fx * s.w, s.y + fy * s.h, 0]);
  return [el.x + x, el.y + y];
}

export interface LiftOptions {
  /** Size relative to the piece as it appears on the phone. Default 1.12. */
  scale?: number;
  /** Offset of the center, in composition pixels. */
  dx?: number;
  dy?: number;
  /** Rotation added to the phone's, in degrees. */
  rotate?: number;
  /** Tilt: the phone's by default, so the piece stays parallel. */
  tiltX?: number;
  tiltY?: number;
  radius?: number;
  name?: string;
  id?: string;
}

/**
 * Creates a cutout with the same piece visible on the phone, laid over the spot
 * where it sits and enlarged: the effect of a card coming off the screen. The tool
 * does the projection math.
 */
export function liftCutout(
  p: Project, device: DeviceElement, source: { anchor?: string; pad?: number; rect?: SourceRect }, opts: LiftOptions = {},
): CutoutElement {
  if (device.device === 'watch') throw new Error(t('For now you can only cut pieces from a phone or an iPad'));
  if (!device.scene) throw new Error(t('The phone isn’t showing any capture'));
  const base = { scene: device.scene, sx: 0, sy: 0, sw: 1, sh: 1, anchor: source.anchor, pad: source.pad };
  let rect: SourceRect;
  if (source.anchor) {
    const src = cutoutSource(p, base, p.sourceLocale);
    if (!src.anchored) throw new Error(t('The capture "{scene}" in {code} has no anchor "{anchor}"', { scene: device.scene, code: p.sourceLocale, anchor: String(source.anchor) }));
    rect = src.rect;
  } else {
    const r = cleanRect(source.rect);
    if (!r) throw new Error(t('Give an anchor or a box {x,y,w,h} in fractions of the capture'));
    rect = r;
  }
  const [lx, ly] = pointOnDevice(p, device, rect.x, rect.y + rect.h / 2);
  const [rx, ry] = pointOnDevice(p, device, rect.x + rect.w, rect.y + rect.h / 2);
  const [cx, cy] = pointOnDevice(p, device, rect.x + rect.w / 2, rect.y + rect.h / 2);
  const onScreen = Math.hypot(rx - lx, ry - ly);
  const scale = opts.scale ?? 1.12;
  const w = Math.max(8, onScreen * scale);
  const h = w * sourceAspect(p, device.scene, rect, p.sourceLocale);
  const screenRadius = deviceScreenRect(p, device).w * 0.035;
  const tiltX = opts.tiltX ?? device.tiltX ?? 0;
  const tiltY = opts.tiltY ?? device.tiltY ?? 0;
  const el: CutoutElement = {
    id: opts.id ?? newId('cutout'),
    name: opts.name ?? (source.anchor ? `Piece ${source.anchor}` : 'Piece'),
    type: 'cutout',
    scene: device.scene,
    sx: rect.x, sy: rect.y, sw: rect.w, sh: rect.h,
    ...(source.anchor ? { anchor: source.anchor } : {}),
    ...(source.pad ? { pad: source.pad } : {}),
    radius: Math.round((opts.radius ?? screenRadius) * scale),
    dropShadow: { color: '#00000059', blur: Math.round(w * 0.09), y: Math.round(w * 0.045) },
    x: Math.round(cx + (opts.dx ?? 0) - w / 2),
    y: Math.round(cy + (opts.dy ?? 0) - h / 2),
    w: Math.round(w), h: Math.round(h),
    rotation: (((device.rotation + (opts.rotate ?? 0)) % 360) + 360) % 360,
    opacity: 1,
    ...(tiltX ? { tiltX } : {}),
    ...(tiltY ? { tiltY } : {}),
  };
  return el;
}

/** The phone under the cutout, if the cutout shows the same capture (for the editor). */
export function deviceBehind(p: Project, el: Element): DeviceElement | null {
  if (el.type !== 'cutout') return null;
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  for (const d of [...p.elements].reverse()) {
    if (d.type !== 'device' || d.scene !== el.scene || d.device === 'watch') continue;
    if (cx >= d.x && cx <= d.x + d.w && cy >= d.y && cy <= d.y + d.h) return d;
  }
  return null;
}
