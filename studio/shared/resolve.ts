// The layout as it appears in one language: the shared one, plus that language's
// tweaks (Project.localeLayout) and the height of the cutouts that follow an anchor.
// Composition, checks and editor work on this view.

import { cutoutBox } from './cutout.ts';
import { Element, LAYOUT_KEYS, LayoutPatch, Project, deviceAspect, watchBandOf, watchModelOf } from './model.ts';
import type { Op } from './ops.ts';

export function layoutPatch(p: Project, locale: string, id: string): LayoutPatch | undefined {
  const patch = p.localeLayout?.[locale]?.[id];
  return patch && Object.keys(patch).length > 0 ? patch : undefined;
}

export function applyLayoutPatch(p: Project, el: Element, patch: LayoutPatch | undefined): Element {
  if (!patch) return el;
  const out = { ...el } as Element;
  if (patch.dx) out.x = el.x + patch.dx;
  if (patch.dy) out.y = el.y + patch.dy;
  if (patch.w !== undefined) {
    // It grows around the center: a width tweak does not move the element.
    out.x += (el.w - patch.w) / 2;
    out.w = patch.w;
  }
  if (patch.h !== undefined) {
    out.y += (el.h - patch.h) / 2;
    out.h = patch.h;
  }
  if (patch.rotation !== undefined) out.rotation = patch.rotation;
  if (patch.hidden !== undefined) out.hidden = patch.hidden || undefined;
  if (patch.fontSize !== undefined && out.type === 'text') out.fontSize = patch.fontSize;
  if (out.type === 'device') {
    const h = Math.round(out.w * deviceAspect(p, out.bezel, out.device, watchModelOf(out), watchBandOf(out)));
    out.y += (out.h - h) / 2;
    out.h = h;
  }
  return out;
}

/** Element as it appears in one language. */
export function resolveElement(p: Project, el: Element, locale: string): Element {
  const out = applyLayoutPatch(p, el, layoutPatch(p, locale, el.id));
  if (out.type === 'cutout') return { ...out, ...cutoutBox(p, out, locale) };
  return out;
}

const cache = new WeakMap<Project, Map<string, Project>>();

/**
 * The project with the elements as they appear in one language and without tweaks
 * per language (already applied): resolving it again changes nothing.
 */
export function resolveForLocale(p: Project, locale: string): Project {
  if (!p.localeLayout && !p.elements.some((e) => e.type === 'cutout')) return p;
  let byLocale = cache.get(p);
  if (!byLocale) cache.set(p, (byLocale = new Map()));
  const hit = byLocale.get(locale);
  if (hit) return hit;
  const view: Project = { ...p, elements: p.elements.map((el) => resolveElement(p, el, locale)) };
  delete view.localeLayout;
  byLocale.set(locale, view);
  return view;
}

const GEOMETRY = ['x', 'y', 'w', 'h', 'rotation', 'fontSize', 'hidden'];

/**
 * Translates the changes made on the view of one language into operations on the
 * project. Moves become differences from the view (so a cutout with a different
 * height in that language does not slip). With `local`, or if the element already
 * has a tweak in that language, position and size go into the tweak and the other
 * languages stay still.
 */
export function routeOps(p: Project, locale: string, local: boolean, ops: Op[]): Op[] {
  if (locale === p.sourceLocale) local = false;
  const out: Op[] = [];
  for (const op of ops) {
    if (op.op !== 'element.update') {
      out.push(op);
      continue;
    }
    const base = p.elements.find((e) => e.id === op.id);
    if (!base) {
      out.push(op);
      continue;
    }
    const view = resolveElement(p, base, locale);
    const current = layoutPatch(p, locale, op.id);
    const toLayout = local || !!current;
    const shared: Record<string, unknown> = {};
    const layout: LayoutPatch = {};
    for (const [k, v] of Object.entries(op.patch)) {
      if (!GEOMETRY.includes(k) || typeof v !== (k === 'hidden' ? 'boolean' : 'number')) {
        shared[k] = v;
        continue;
      }
      if (k === 'x' || k === 'y') {
        const d = (v as number) - (view as unknown as Record<string, number>)[k];
        if (toLayout) layout[k === 'x' ? 'dx' : 'dy'] = Math.round(((current?.[k === 'x' ? 'dx' : 'dy'] ?? 0) + d) * 100) / 100;
        else shared[k] = Math.round(((base as unknown as Record<string, number>)[k] + d) * 100) / 100;
      } else if (toLayout && (k === 'w' || k === 'h')) {
        // Sizes are saved as values; the position must be corrected because the tweak grows around the center.
        const size = v as number;
        const key = k === 'w' ? 'dx' : 'dy';
        const pos = k === 'w' ? 'x' : 'y';
        const start = (base as unknown as Record<string, number>)[k];
        const wanted = 'x' in op.patch && k === 'w' ? (op.patch.x as number) : 'y' in op.patch && k === 'h' ? (op.patch.y as number) : (view as unknown as Record<string, number>)[pos];
        layout[k] = size;
        layout[key] = Math.round((wanted - ((base as unknown as Record<string, number>)[pos] + (start - size) / 2)) * 100) / 100;
      } else if (toLayout) {
        (layout as Record<string, unknown>)[k] = v;
      } else shared[k] = v;
    }
    if (Object.keys(shared).length) out.push({ op: 'element.update', id: op.id, patch: shared });
    if (Object.keys(layout).length) out.push({ op: 'layout.set', locale, id: op.id, patch: layout });
  }
  return out;
}

export { LAYOUT_KEYS };
