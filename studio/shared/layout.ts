// Geometry of several elements together: bounds, groups, alignment, distribution
// and copies. Calculations only: changes go through the operations.

import { Element, Project, formatOf, frameX, newId } from './model.ts';
import type { Op } from './ops.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Axis-aligned bounds of an element, rotation included. */
export function boundsOf(el: Pick<Element, 'x' | 'y' | 'w' | 'h' | 'rotation'>): Box {
  const a = ((el.rotation || 0) * Math.PI) / 180;
  if (!a) return { x: el.x, y: el.y, w: el.w, h: el.h };
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = el.w * c + el.h * s;
  const h = el.w * s + el.h * c;
  return { x: el.x + el.w / 2 - w / 2, y: el.y + el.h / 2 - h / 2, w, h };
}

export function unionBounds(els: Pick<Element, 'x' | 'y' | 'w' | 'h' | 'rotation'>[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of els) {
    const b = boundsOf(el);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Adds all the group members to the ids, in layer order. */
export function expandGroups(p: Project, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const groups = new Set<string>();
  for (const el of p.elements) if (set.has(el.id) && el.group) groups.add(el.group);
  return p.elements.filter((el) => set.has(el.id) || (el.group !== undefined && groups.has(el.group))).map((el) => el.id);
}

/** Index of the image that contains the center of the box. */
export function frameIndexOf(p: Project, box: Box): number {
  const step = formatOf(p).width + p.cropGap;
  return Math.min(p.frames.length - 1, Math.max(0, Math.floor((box.x + box.w / 2) / step)));
}

export function frameBox(p: Project, index: number): Box {
  const f = formatOf(p);
  return { x: frameX(p, index), y: 0, w: f.width, h: f.height };
}

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

/** Offset that brings a box to the edge or the center of another one. */
export function alignDelta(b: Box, mode: AlignMode, target: Box): { dx: number; dy: number } {
  if (mode === 'left') return { dx: target.x - b.x, dy: 0 };
  if (mode === 'centerX') return { dx: target.x + target.w / 2 - (b.x + b.w / 2), dy: 0 };
  if (mode === 'right') return { dx: target.x + target.w - (b.x + b.w), dy: 0 };
  if (mode === 'top') return { dx: 0, dy: target.y - b.y };
  if (mode === 'centerY') return { dx: 0, dy: target.y + target.h / 2 - (b.y + b.h / 2) };
  return { dx: 0, dy: target.y + target.h - (b.y + b.h) };
}

function shiftOps(els: Element[], delta: (el: Element) => { dx: number; dy: number }): Op[] {
  const ops: Op[] = [];
  for (const el of els) {
    if (el.locked) continue;
    const { dx, dy } = delta(el);
    const patch: Record<string, number> = {};
    if (Math.round(dx) !== 0) patch.x = Math.round(el.x + dx);
    if (Math.round(dy) !== 0) patch.y = Math.round(el.y + dy);
    if (Object.keys(patch).length) ops.push({ op: 'element.update', id: el.id, patch });
  }
  return ops;
}

/** Aligns each element, on its own, to a reference box. */
export function alignOps(els: Element[], mode: AlignMode, target: Box): Op[] {
  return shiftOps(els, (el) => alignDelta(boundsOf(el), mode, target));
}

/** Aligns the elements as a single block, without changing the distances between them. */
export function alignBlockOps(els: Element[], mode: AlignMode, target: Box): Op[] {
  const d = alignDelta(unionBounds(els), mode, target);
  return shiftOps(els, () => d);
}

/** Equal gaps between the bounds; the first and the last stay in place. */
export function distributeOps(els: Element[], axis: 'x' | 'y'): Op[] {
  const items = els.map((el) => ({ el, b: boundsOf(el) })).sort((a, b) => (axis === 'x' ? a.b.x - b.b.x : a.b.y - b.b.y));
  if (items.length < 3) return [];
  const size = (b: Box) => (axis === 'x' ? b.w : b.h);
  const pos = (b: Box) => (axis === 'x' ? b.x : b.y);
  const first = items[0].b, last = items[items.length - 1].b;
  const free = pos(last) + size(last) - pos(first) - items.reduce((s, i) => s + size(i.b), 0);
  const gap = free / (items.length - 1);
  const ops: Op[] = [];
  let cursor = pos(first) + size(first) + gap;
  for (const item of items.slice(1, -1)) {
    const delta = Math.round(cursor - pos(item.b));
    if (delta !== 0 && !item.el.locked) ops.push({ op: 'element.update', id: item.el.id, patch: axis === 'x' ? { x: item.el.x + delta } : { y: item.el.y + delta } });
    cursor += size(item.b) + gap;
  }
  return ops;
}

export interface ClipItem {
  element: Element;
  /** Text per language, only for text elements. */
  texts?: Record<string, string>;
}

/** Takes a snapshot of the elements (in layer order) with their texts. */
export function snapshotItems(p: Project, ids: string[]): ClipItem[] {
  const set = new Set(ids);
  return p.elements.filter((el) => set.has(el.id)).map((el) => ({
    element: structuredClone(el),
    ...(el.type === 'text' ? { texts: Object.fromEntries(p.locales.map((l) => [l, p.texts[l]?.[el.id] ?? ''])) } : {}),
  }));
}

/**
 * Operations that add copies of the elements, moved by (dx, dy). Groups stay
 * groups, but separate from the originals. The copies go on top.
 */
export function copyOps(p: Project, items: ClipItem[], dx: number, dy: number, rename = true): { ops: Op[]; ids: string[] } {
  const groups = new Map<string, string>();
  const ops: Op[] = [];
  const ids: string[] = [];
  for (const item of items) {
    const el = structuredClone(item.element);
    el.id = newId(el.type);
    if (rename) el.name = `${el.name} copia`.slice(0, 60);
    el.x += dx;
    el.y += dy;
    if (el.group) {
      if (!groups.has(el.group)) groups.set(el.group, newId('g'));
      el.group = groups.get(el.group)!;
    }
    if ((el.type === 'device' || el.type === 'lens') && el.scene && !p.scenes.includes(el.scene)) el.scene = p.scenes[0] ?? '';
    let texts: Record<string, string> | undefined;
    if (item.texts) {
      const any = item.texts[p.sourceLocale] ?? Object.values(item.texts).find((t) => t) ?? '';
      texts = Object.fromEntries(p.locales.map((l) => [l, item.texts![l] ?? any]));
    }
    ops.push({ op: 'element.add', element: el, ...(texts ? { texts } : {}) });
    ids.push(el.id);
  }
  return { ops, ids };
}
