// Shape library. Rectangle, ellipse and pill are CSS boxes with rounded corners;
// the others are paths computed on the actual size of the element, so outline and
// corners are not distorted when it is widened.

import type { ShapeElement, ShapeKind } from './model.ts';
import { shapeKindOf } from './model.ts';

export interface ShapeParam {
  label: string;
  min: number;
  max: number;
  def: number;
}

export interface ShapeInfo {
  id: ShapeKind;
  name: string;
  /** The radius rounds the corners. */
  radius?: boolean;
  points?: ShapeParam;
  amount?: ShapeParam;
  sweep?: ShapeParam;
  /** Height/width suggested when the shape is added. */
  aspect: number;
}

const pct = (label: string, def: number): ShapeParam => ({ label, min: 0, max: 100, def });

export const SHAPES: ShapeInfo[] = [
  { id: 'rect', name: 'Rectangle', radius: true, aspect: 1 },
  { id: 'ellipse', name: 'Ellipse', aspect: 1 },
  { id: 'pill', name: 'Pill', aspect: 0.3 },
  { id: 'triangle', name: 'Triangle', radius: true, amount: pct('Apex', 50), aspect: 0.9 },
  { id: 'polygon', name: 'Polygon', radius: true, points: { label: 'Sides', min: 3, max: 12, def: 6 }, aspect: 1 },
  { id: 'star', name: 'Star', radius: true, points: { label: 'Points', min: 3, max: 24, def: 5 }, amount: pct('Inset', 55), aspect: 1 },
  { id: 'seal', name: 'Seal', radius: true, points: { label: 'Teeth', min: 8, max: 40, def: 18 }, amount: pct('Inset', 13), aspect: 1 },
  { id: 'ring', name: 'Ring', amount: pct('Thickness', 22), aspect: 1 },
  { id: 'arc', name: 'Arc', amount: pct('Thickness', 22), sweep: { label: 'Sweep', min: 5, max: 360, def: 220 }, aspect: 1 },
  { id: 'arrow', name: 'Arrow', radius: true, amount: pct('Thickness', 36), aspect: 0.45 },
  { id: 'wave', name: 'Wave', points: { label: 'Waves', min: 1, max: 12, def: 3 }, amount: pct('Sweep', 50), aspect: 0.35 },
  { id: 'blob', name: 'Blob', points: { label: 'Lobes', min: 3, max: 12, def: 6 }, amount: pct('Irregularity', 55), aspect: 0.9 },
  { id: 'bubble', name: 'Speech bubble', radius: true, amount: pct('Tail', 50), aspect: 0.6 },
];

export function shapeInfo(kind: ShapeKind): ShapeInfo {
  return SHAPES.find((s) => s.id === kind) ?? SHAPES[0];
}

type Pt = [number, number];
const n2 = (v: number) => Math.round(v * 100) / 100;
const fmt = (p: Pt) => `${n2(p[0])} ${n2(p[1])}`;

/** Closed polygon with corners rounded by radius r (reduced where the sides are short). */
function roundedPolygon(pts: Pt[], r: number): string {
  const n = pts.length;
  if (r <= 0.01) return `M${pts.map(fmt).join('L')}Z`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n], cur = pts[i], next = pts[(i + 1) % n];
    const a: Pt = [prev[0] - cur[0], prev[1] - cur[1]], b: Pt = [next[0] - cur[0], next[1] - cur[1]];
    const la = Math.hypot(a[0], a[1]) || 1, lb = Math.hypot(b[0], b[1]) || 1;
    const cut = Math.min(r, la / 2, lb / 2);
    const p1: Pt = [cur[0] + (a[0] / la) * cut, cur[1] + (a[1] / la) * cut];
    const p2: Pt = [cur[0] + (b[0] / lb) * cut, cur[1] + (b[1] / lb) * cut];
    d += `${i === 0 ? 'M' : 'L'}${fmt(p1)}Q${fmt(cur)} ${fmt(p2)}`;
  }
  return d + 'Z';
}

function radial(n: number, w: number, h: number, inner: number): Pt[] {
  const pts: Pt[] = [];
  const count = inner < 1 ? n * 2 : n;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const k = inner < 1 && i % 2 === 1 ? inner : 1;
    pts.push([w / 2 + (w / 2) * k * Math.cos(a), h / 2 + (h / 2) * k * Math.sin(a)]);
  }
  return pts;
}

/** Stable pseudo-random number in 0..1: the same blob on every draw. */
function noise(i: number, seed: number): number {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function smoothClosed(pts: Pt[]): string {
  const n = pts.length;
  let d = `M${fmt(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`;
  }
  return d + 'Z';
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n2(cx - rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 0 ${n2(cx + rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 0 ${n2(cx - rx)} ${n2(cy)}Z`;
}

export interface ShapePath {
  d: string;
  evenodd?: boolean;
}

type ShapeFields = Pick<ShapeElement, 'shape' | 'ellipse' | 'radius' | 'points' | 'amount' | 'sweep'>;

/** Path in the 0,0–w,h box. null = CSS box (rectangle, ellipse, pill). */
export function shapePath(el: ShapeFields, w: number, h: number): ShapePath | null {
  const kind = shapeKindOf(el);
  const info = shapeInfo(kind);
  const points = Math.round(Math.min(info.points?.max ?? 40, Math.max(info.points?.min ?? 2, el.points ?? info.points?.def ?? 5)));
  const amount = Math.min(100, Math.max(0, el.amount ?? info.amount?.def ?? 50)) / 100;
  const r = Math.max(0, el.radius || 0);
  switch (kind) {
    case 'rect':
    case 'ellipse':
    case 'pill':
      return null;
    case 'triangle':
      return { d: roundedPolygon([[w * amount, 0], [w, h], [0, h]], r) };
    case 'polygon':
      return { d: roundedPolygon(radial(points, w, h, 1), r) };
    case 'star':
    case 'seal':
      return { d: roundedPolygon(radial(points, w, h, Math.max(0.05, 1 - amount)), r) };
    case 'ring': {
      const t = Math.max(1, (Math.min(w, h) / 2) * Math.max(0.02, amount));
      const inner = w / 2 - t > 0.5 && h / 2 - t > 0.5 ? ellipsePath(w / 2, h / 2, w / 2 - t, h / 2 - t) : '';
      return { d: ellipsePath(w / 2, h / 2, w / 2, h / 2) + inner, evenodd: true };
    }
    case 'arc': {
      const sweep = Math.min(360, Math.max(5, el.sweep ?? info.sweep!.def));
      if (sweep >= 359.5) return shapePath({ ...el, shape: 'ring' }, w, h);
      const t = Math.max(1, (Math.min(w, h) / 2) * Math.max(0.02, amount));
      const rx = w / 2, ry = h / 2, ix = Math.max(0.5, rx - t), iy = Math.max(0.5, ry - t);
      const a0 = ((-90 - sweep / 2) * Math.PI) / 180, a1 = ((-90 + sweep / 2) * Math.PI) / 180;
      const at = (a: number, x: number, y: number): Pt => [w / 2 + x * Math.cos(a), h / 2 + y * Math.sin(a)];
      const large = sweep > 180 ? 1 : 0;
      const cap = n2(t / 2);
      return {
        d: `M${fmt(at(a0, rx, ry))}A${n2(rx)} ${n2(ry)} 0 ${large} 1 ${fmt(at(a1, rx, ry))}A${cap} ${cap} 0 0 1 ${fmt(at(a1, ix, iy))}`
          + `A${n2(ix)} ${n2(iy)} 0 ${large} 0 ${fmt(at(a0, ix, iy))}A${cap} ${cap} 0 0 1 ${fmt(at(a0, rx, ry))}Z`,
      };
    }
    case 'arrow': {
      const head = Math.min(w * 0.6, h * 0.95);
      const shaft = (h * Math.max(0.04, amount)) / 2;
      return { d: roundedPolygon([[0, h / 2 - shaft], [w - head, h / 2 - shaft], [w - head, 0], [w, h / 2], [w - head, h], [w - head, h / 2 + shaft], [0, h / 2 + shaft]], r) };
    }
    case 'wave': {
      // Crests and troughs alternating along the top edge; the rest fills the box.
      const amp = Math.min(h, h * amount);
      const half = w / (points * 2);
      let d = `M0 ${n2(amp)}`;
      for (let i = 0; i < points * 2; i++) {
        const x0 = i * half, x1 = x0 + half;
        const y0 = i % 2 === 0 ? amp : 0, y1 = i % 2 === 0 ? 0 : amp;
        d += `C${n2(x0 + half * 0.3642)} ${n2(y0)} ${n2(x1 - half * 0.3642)} ${n2(y1)} ${n2(x1)} ${n2(y1)}`;
      }
      return { d: `${d}L${n2(w)} ${n2(h)}L0 ${n2(h)}Z` };
    }
    case 'blob': {
      const pts: Pt[] = [];
      for (let i = 0; i < points; i++) {
        const a = -Math.PI / 2 + ((i + (noise(i, points) - 0.5) * 0.5 * amount) * 2 * Math.PI) / points;
        const k = 1 - noise(i + 31, points) * 0.42 * amount;
        pts.push([w / 2 + (w / 2) * k * Math.cos(a), h / 2 + (h / 2) * k * Math.sin(a)]);
      }
      // The smooth curve goes beyond the points: bring it back into the box.
      const s = 0.93;
      return { d: smoothClosed(pts.map(([x, y]) => [w / 2 + (x - w / 2) * s, h / 2 + (y - h / 2) * s] as Pt)) };
    }
    case 'bubble': {
      const tail = Math.min(h * 0.45, Math.min(w, h) * 0.36 * amount);
      const bh = h - tail;
      const rr = Math.min(r, w / 2, bh / 2);
      const tx = Math.min(w - rr - 1, Math.max(rr, w * 0.2));
      const tw = Math.min(w - rr - tx, Math.max(tail * 1.1, 1));
      return {
        d: `M${n2(rr)} 0H${n2(w - rr)}A${n2(rr)} ${n2(rr)} 0 0 1 ${n2(w)} ${n2(rr)}V${n2(bh - rr)}A${n2(rr)} ${n2(rr)} 0 0 1 ${n2(w - rr)} ${n2(bh)}`
          + `H${n2(tx + tw)}L${n2(tx - tail * 0.25)} ${n2(h)}L${n2(tx)} ${n2(bh)}H${n2(rr)}A${n2(rr)} ${n2(rr)} 0 0 1 0 ${n2(bh - rr)}V${n2(rr)}A${n2(rr)} ${n2(rr)} 0 0 1 ${n2(rr)} 0Z`,
      };
    }
  }
}

/** CSS radius of the box shapes. */
export function shapeRadius(el: ShapeFields, w: number, h: number): string | number {
  const kind = shapeKindOf(el);
  if (kind === 'ellipse') return '50%';
  if (kind === 'pill') return Math.min(w, h) / 2;
  return el.radius;
}
