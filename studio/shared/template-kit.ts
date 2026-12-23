// Tools shared by the starting templates: system fonts, a builder with coordinates
// in fractions of the format, texts per language.

import { LiftOptions, liftCutout, sourceAspect } from './cutout.ts';
import { graphicAspect } from './graphics.ts';
import {
  Bezel, CutoutElement, DeviceElement, DeviceKind, WatchModel, Element, FORMATS, Fill, LensElement, Project, ShapeElement, ShapeKind, SourceRect, TextElement, deviceAspect, frameX,
} from './model.ts';

export const SANS = 'system-ui, -apple-system, "Helvetica Neue", sans-serif';
export const HELVETICA = '"Helvetica Neue", Helvetica, Arial, sans-serif';
export const AVENIR = '"Avenir Next", Avenir, sans-serif';
export const SERIF = 'Charter, "Iowan Old Style", Georgia, serif';
export const MONO = 'Menlo, Monaco, monospace';
export const BLACK = '"Arial Black", "Helvetica Neue", sans-serif';
export const ROUNDED = '"Arial Rounded MT Bold", "Helvetica Neue", sans-serif';
export const CONDENSED = '"Avenir Next Condensed", "Arial Narrow", sans-serif';
export const DIDOT = 'Didot, "Bodoni 72", serif';
export const FUTURA = 'Futura, "Trebuchet MS", sans-serif';
export const ROCKWELL = 'Rockwell, "American Typewriter", serif';
export const BASKERVILLE = 'Baskerville, Georgia, serif';
export const HOEFLER = '"Hoefler Text", "Iowan Old Style", Georgia, serif';
export const IOWAN = '"Iowan Old Style", Georgia, serif';
export const CASLON = '"Big Caslon", Baskerville, Georgia, serif';

/**
 * Pieces of the demo captures, in fractions of the capture: the list has three
 * cards one below the other, the detail has a photo, three boxes of figures and a
 * button at the bottom. With different captures the cutout stays where it is and
 * must be aimed again (or tied to an anchor): the guide says so.
 */
// Pieces of the demo captures, in fractions of the capture. Only areas that stay in
// place across languages: in the detail screen the boxes below the title move down
// when the title wraps, so they are not here.
export const PIECE = {
  listCard: (i: number): Piece => ({ rect: { x: 0.0455, y: [0.2116, 0.4717, 0.7318][i] ?? 0.2116, w: 0.909, h: 0.2426 }, radius: 0.037 }),
  hero: { rect: { x: 0.0455, y: 0.1215, w: 0.909, h: 0.2089 }, radius: 0.05 } as Piece,
  /** Square tile from the photo of card i in the list: on the right with the sun, or in the center on the peak. */
  tile: (i: number, at: 'right' | 'mid' = 'right'): Piece => ({ rect: { x: at === 'mid' ? 0.37 : 0.6818, y: ([0.2116, 0.4717, 0.7318][i] ?? 0.2116) + 0.004, w: 0.2607, h: 0.12 }, radius: 0.14 }),
  button: { rect: { x: 0.0455, y: 0.9037, w: 0.909, h: 0.0482 }, radius: 0.0576 } as Piece,
};

export interface Piece {
  rect: SourceRect;
  /** Corner radius as a fraction of the piece width. */
  radius: number;
}

export type Copy = Record<string, Record<string, string>>;
export type Build = (project: Project) => Copy;

interface Span {
  id: string;
  from: number;
  count: number;
  /** Distance from the left edge of the first image covered. */
  offset: number;
}

// Elements that cover several whole images: when the store gap spreads the crops
// apart they must widen with them, otherwise a strip stays uncovered at the edges.
const SPANS = new WeakMap<Project, Span[]>();

/** To be called after the gap between the crops has been applied. */
export function fitSpans(project: Project): void {
  const W = FORMATS[project.format].width;
  for (const s of SPANS.get(project) ?? []) {
    const el = project.elements.find((e) => e.id === s.id);
    if (!el) continue;
    el.x = frameX(project, s.from) + s.offset;
    el.w += (s.count - 1) * project.cropGap;
  }
  SPANS.delete(project);
}

export interface ShapeOptions {
  xW: number;
  yH: number;
  wW: number;
  hH?: number;
  hW?: number;
  fill: Fill | string;
  radiusW?: number;
  ellipse?: boolean;
  opacity?: number;
  rotation?: number;
  kind?: ShapeKind;
  points?: number;
  amount?: number;
  sweep?: number;
  /** Blur, as a fraction of W. */
  blurW?: number;
  /** Color and thickness (fraction of W) of the outline. */
  stroke?: [string, number];
  /** Color, blur and vertical offset (fractions of W) of the shadow. */
  shadow?: [string, number, number];
}

/** Small builder: coordinates in fractions of the format's width (W) and height (H). */
export function builder(project: Project) {
  const { width: W, height: H } = FORMATS[project.format];
  const elements: Element[] = [];
  const spans: Span[] = [];
  SPANS.set(project, spans);
  const api = {
    W,
    H,
    elements,
    /** xW and wW (fractions of W inside the image) replace the symmetric margin padW. */
    text(id: string, name: string, frame: number, o: Partial<TextElement> & { yH: number; hH: number; sizeW: number; padW?: number; xW?: number; wW?: number }): void {
      const pad = Math.round(W * (o.padW ?? 0.08));
      const { yH, hH, sizeW, padW: _p, xW, wW, ...rest } = o;
      elements.push({
        id, name, type: 'text', x: frame * W + (xW !== undefined ? Math.round(W * xW) : pad), y: Math.round(H * yH), w: wW !== undefined ? Math.round(W * wW) : W - 2 * pad, h: Math.round(H * hH), rotation: 0, opacity: 1,
        fontFamily: SANS, fontSize: Math.round(W * sizeW), fontWeight: 800, color: '#ffffff', align: 'center', valign: 'middle', lineHeight: 1.08, letterSpacing: -1.5,
        ...rest,
      });
    },
    phone(id: string, name: string, scene: string, o: { centerW: number; yH: number; wW: number; rotation?: number; tiltX?: number; tiltY?: number; bezel?: Bezel; shadow?: boolean; kind?: DeviceKind; watchModel?: WatchModel; finish?: string; band?: string; bandColor?: string }): void {
      const bezel = o.bezel ?? 'black';
      const w = Math.round(W * o.wW);
      const el: DeviceElement = {
        id, name, type: 'device', scene, bezel, shadow: o.shadow ?? true,
        x: Math.round(W * o.centerW - w / 2), y: Math.round(H * o.yH), w, h: Math.round(w * deviceAspect(project, bezel, o.kind, o.watchModel, o.band ?? (o.watchModel === 'ultra' || !o.watchModel ? 'alpine' : 'sport'))), rotation: o.rotation ?? 0, opacity: 1,
      };
      if (o.tiltX) el.tiltX = o.tiltX;
      if (o.tiltY) el.tiltY = o.tiltY;
      if (o.kind === 'watch') {
        el.device = 'watch';
        el.watchModel = o.watchModel ?? 'ultra';
        if (o.finish) el.watchFinish = o.finish;
        if (o.band) el.band = o.band;
        if (o.bandColor) el.bandColor = o.bandColor;
      }
      elements.push(el);
    },
    graphic(id: string, name: string, graphic: string, o: { xW: number; yH: number; wW: number; color: string; flipX?: boolean; opacity?: number; rotation?: number }): void {
      const w = Math.round(W * o.wW);
      elements.push({
        id, name, type: 'graphic', graphic, color: o.color, ...(o.flipX ? { flipX: true } : {}),
        x: Math.round(W * o.xW), y: Math.round(H * o.yH), w, h: Math.round(w * graphicAspect(graphic)), rotation: o.rotation ?? 0, opacity: o.opacity ?? 1,
      });
    },
    shape(id: string, name: string, o: ShapeOptions): void {
      const el: ShapeElement = {
        id, name, type: 'shape', x: Math.round(W * o.xW), y: Math.round(H * o.yH), w: Math.max(4, Math.round(W * o.wW)),
        h: Math.max(4, Math.round(o.hW !== undefined ? W * o.hW : H * (o.hH ?? 0.1))), rotation: o.rotation ?? 0, opacity: o.opacity ?? 1,
        fill: typeof o.fill === 'string' ? { type: 'solid', color: o.fill } : o.fill, radius: Math.round(W * (o.radiusW ?? 0)),
      };
      if (o.kind) el.shape = o.kind;
      else if (o.ellipse) el.ellipse = true;
      if (o.points !== undefined) el.points = o.points;
      if (o.amount !== undefined) el.amount = o.amount;
      if (o.sweep !== undefined) el.sweep = o.sweep;
      if (o.blurW) el.blur = Math.round(W * o.blurW);
      if (o.stroke) {
        el.strokeColor = o.stroke[0];
        el.strokeWidth = Math.max(1, Math.round(W * o.stroke[1]));
      }
      if (o.shadow) el.dropShadow = { color: o.shadow[0], blur: Math.round(W * o.shadow[1]), y: Math.round(W * o.shadow[2]) };
      elements.push(el);
    },
    /** Band that covers `count` whole images starting from `from`, store gaps included. */
    band(id: string, name: string, from: number, count: number, o: Omit<ShapeOptions, 'xW' | 'wW'> & { xW?: number; wW?: number }): void {
      api.shape(id, name, { ...o, xW: from + (o.xW ?? 0), wW: o.wW ?? count });
      spans.push({ id, from, count, offset: Math.round(W * (o.xW ?? 0)) });
    },
    /** Text laid across `count` images: it crosses the edges on purpose. */
    wideText(id: string, name: string, from: number, count: number, o: Partial<TextElement> & { yH: number; hH: number; sizeW: number }): void {
      api.text(id, name, from, { ...o, xW: 0, wW: count, allowSplit: true });
      spans.push({ id, from, count, offset: 0 });
    },
    /** Piece of capture that floats on its own, without a phone. */
    cutout(id: string, name: string, scene: string, piece: Piece, o: { centerW: number; yH: number; wW: number; rotation?: number; tiltX?: number; tiltY?: number; shadow?: [string, number, number] | false; stroke?: [string, number] }): void {
      const w = Math.round(W * o.wW);
      // Same rule as the editor operations: the height follows the piece.
      const h = Math.round(w * sourceAspect(project, scene, piece.rect, project.sourceLocale) * 100) / 100;
      const el: CutoutElement = {
        id, name, type: 'cutout', scene, sx: piece.rect.x, sy: piece.rect.y, sw: piece.rect.w, sh: piece.rect.h,
        x: Math.round(W * o.centerW - w / 2), y: Math.round(H * o.yH), w, h, rotation: o.rotation ?? 0, opacity: 1, radius: Math.round(w * piece.radius),
      };
      const shadow = o.shadow === undefined ? ['#00000040', 0.05, 0.025] as [string, number, number] : o.shadow;
      if (shadow) el.dropShadow = { color: shadow[0], blur: Math.round(W * shadow[1]), y: Math.round(W * shadow[2]) };
      if (o.stroke) {
        el.strokeColor = o.stroke[0];
        el.strokeWidth = Math.max(1, Math.round(W * o.stroke[1]));
      }
      if (o.tiltX) el.tiltX = o.tiltX;
      if (o.tiltY) el.tiltY = o.tiltY;
      elements.push(el);
    },
    /**
     * The same piece visible on the screen of a phone already added, lifted and
     * enlarged above it. dxW and dyH move the center.
     */
    lift(id: string, name: string, phoneId: string, piece: Piece, o: Omit<LiftOptions, 'id' | 'name' | 'dx' | 'dy' | 'radius'> & { dxW?: number; dyH?: number } = {}): void {
      const phone = elements.find((e): e is DeviceElement => e.id === phoneId && e.type === 'device');
      if (!phone) throw new Error(`Phone ${phoneId} is missing`);
      const { dxW, dyH, ...rest } = o;
      const draft = liftCutout(project, phone, { rect: piece.rect }, { ...rest, id, name, dx: W * (dxW ?? 0), dy: H * (dyH ?? 0) });
      draft.radius = Math.round(draft.w * piece.radius);
      draft.h = Math.round(draft.w * sourceAspect(project, phone.scene, piece.rect, project.sourceLocale) * 100) / 100;
      elements.push(draft);
    },
    /** Magnifier that enlarges a point of the capture. Round if hW is not given. */
    lens(id: string, name: string, scene: string, o: { centerW: number; yH: number; wW: number; hW?: number; focusX: number; focusY: number; zoom: number; radiusW?: number; stroke?: [string, number]; shadow?: boolean; rotation?: number }): void {
      const w = Math.round(W * o.wW);
      const el: LensElement = {
        id, name, type: 'lens', scene, x: Math.round(W * o.centerW - w / 2), y: Math.round(H * o.yH), w, h: Math.round(W * (o.hW ?? o.wW)), rotation: o.rotation ?? 0, opacity: 1,
        focusX: o.focusX, focusY: o.focusY, zoom: o.zoom, radius: Math.round(W * (o.radiusW ?? 0)), shadow: o.shadow ?? true,
      };
      if (o.hW === undefined && o.radiusW === undefined) el.ellipse = true;
      if (o.stroke) {
        el.strokeColor = o.stroke[0];
        el.strokeWidth = Math.max(1, Math.round(W * o.stroke[1]));
      }
      elements.push(el);
    },
  };
  return api;
}

export function frames(names: string[]): Project['frames'] {
  return names.map((name, i) => ({ id: `f${i + 1}`, name }));
}

export function numbered(prefix: string, en: string[], it: string[]): Copy {
  const out: Copy = { en: {}, it: {} };
  en.forEach((t, i) => (out.en[`${prefix}_${i + 1}`] = t));
  it.forEach((t, i) => (out.it[`${prefix}_${i + 1}`] = t));
  return out;
}

export function merge(...copies: Copy[]): Copy {
  const out: Copy = { en: {}, it: {} };
  for (const c of copies) for (const lang of Object.keys(c)) out[lang] = { ...out[lang], ...c[lang] };
  return out;
}
