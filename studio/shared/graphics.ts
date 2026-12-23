// Vector graphics. Each graphic is an SVG fragment that uses `currentColor`, so
// the color can be changed from the inspector.

export interface Graphic {
  id: string;
  name: string;
  /** x, y, width, height of the viewBox. */
  viewBox: [number, number, number, number];
  body: string;
}

const f = (n: number) => Math.round(n * 100) / 100;

/** Solid almond-shaped leaf, from the base (cx, cy) along the given angle. */
function leaf(cx: number, cy: number, angleDeg: number, len: number, wid: number): string {
  const a = (angleDeg * Math.PI) / 180;
  const p = (x: number, y: number) => `${f(cx + x * Math.cos(a) - y * Math.sin(a))} ${f(cy + x * Math.sin(a) + y * Math.cos(a))}`;
  return `M${p(0, 0)}C${p(len * 0.18, -wid)} ${p(len * 0.8, -wid * 0.92)} ${p(len, 0)}C${p(len * 0.8, wid * 0.92)} ${p(len * 0.18, wid)} ${p(0, 0)}Z`;
}

/**
 * Left laurel branch: solid leaves in pairs along an open arc, without a stem,
 * plus one leaf at the top and one lying at the base.
 */
function laurelBranch(): string {
  const cx = 95, cy = 60, r = 62, pairs = 5;
  const from = 128, to = 226;
  const leaves: string[] = [];
  const at = (t: number) => ({ x: cx + r * Math.cos((t * Math.PI) / 180), y: cy + r * Math.sin((t * Math.PI) / 180), tangent: t + 90 });
  for (let i = 0; i < pairs; i++) {
    const n = at(from + ((i + 0.35) * (to - from)) / pairs);
    const off = (deg: number, d: number) => ({ x: n.x + d * Math.cos((deg * Math.PI) / 180), y: n.y + d * Math.sin((deg * Math.PI) / 180) });
    const outer = off(n.tangent - 52, 2.2), inner = off(n.tangent + 46, 2.2);
    leaves.push(leaf(outer.x, outer.y, n.tangent - 52, 20, 7.2), leaf(inner.x, inner.y, n.tangent + 46, 18, 6.6));
  }
  const top = at(to + 3);
  leaves.push(leaf(top.x, top.y, top.tangent + 6, 18, 6.4));
  const base = at(from - 2);
  leaves.push(leaf(base.x + 1, base.y + 4, 12, 20, 6.8));
  return `<path d="${leaves.join('')}"/>`;
}

function starPath(cx: number, cy: number, outer: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : outer * 0.42;
    const a = (-90 + i * 36) * (Math.PI / 180);
    pts.push(`${f(cx + radius * Math.cos(a))} ${f(cy + radius * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
}

const branch = laurelBranch();

export const GRAPHICS: Graphic[] = [
  { id: 'laurel-wreath', name: 'Laurel wreath', viewBox: [8, -12, 254, 138], body: `${branch}<g transform="translate(270 0) scale(-1 1)">${branch}</g>` },
  { id: 'laurel-branch', name: 'Laurel branch', viewBox: [8, -12, 78, 138], body: branch },
  { id: 'stars', name: 'Five stars', viewBox: [0, 0, 120, 22], body: `<path d="${[0, 1, 2, 3, 4].map((i) => starPath(12 + i * 24, 11.5, 11)).join('')}"/>` },
  { id: 'star', name: 'Star', viewBox: [0, 0, 100, 96], body: `<path d="${starPath(50, 52, 50)}"/>` },
  {
    id: 'shield-check', name: 'Shield', viewBox: [8, 2, 84, 96],
    body: '<path fill-rule="evenodd" d="M50 4 88 18V48C88 72 71 89 50 96 29 89 12 72 12 48V18ZM27 50 44 67 74 35 66 28 43.5 52 34 43Z"/>',
  },
  {
    id: 'check-circle', name: 'Checkmark', viewBox: [0, 0, 100, 100],
    body: '<path fill-rule="evenodd" d="M50 2A48 48 0 1 1 50 98 48 48 0 0 1 50 2ZM25 52 43 70 77 34 68 26 42.5 53 33 44Z"/>',
  },
  {
    id: 'sparkle', name: 'Sparkle', viewBox: [0, 0, 100, 100],
    body: '<path d="M42 10C45 40 58 53 88 56 58 59 45 72 42 100 39 72 26 59 0 56 26 53 39 40 42 10ZM82 0C83 11 88 16 100 18 88 20 83 25 82 36 81 25 76 20 64 18 76 16 81 11 82 0Z"/>',
  },
  {
    id: 'arrow', name: 'Curved arrow', viewBox: [0, 0, 120, 80],
    body: '<path d="M8 70C22 24 62 10 98 30" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="M112 40 104 10 82 34Z"/>',
  },
  {
    id: 'medal', name: 'Medal', viewBox: [10, 0, 80, 100],
    body: `<path d="M30 58 20 98 36 88 46 100 52 62ZM70 58 80 98 64 88 54 100 48 62Z" opacity=".75"/><path fill-rule="evenodd" d="M50 2A32 32 0 1 1 50 66 32 32 0 0 1 50 2Z${starPath(50, 35, 17)}"/>`,
  },
  { id: 'heart', name: 'Heart', viewBox: [0, 4, 100, 90], body: '<path d="M50 92C18 70 2 52 2 32 2 16 14 6 27 6 37 6 45 11 50 20 55 11 63 6 73 6 86 6 98 16 98 32 98 52 82 70 50 92Z"/>' },
];

export function graphicById(id: string): Graphic {
  return GRAPHICS.find((g) => g.id === id) ?? GRAPHICS[0];
}

/** Height/width ratio. */
export function graphicAspect(id: string): number {
  const g = graphicById(id);
  return g.viewBox[3] / g.viewBox[2];
}
