// Small 3D engine for the tilted devices. No WebGL: the geometry (extruded bodies
// with rounded edges) is projected here and drawn as SVG polygons; the flat faces
// with the capture use the very same transform in CSS. Both the editor and the
// export go through this file.

export type Vec3 = [number, number, number];

/** Maximum tilt: beyond it, the device is almost edge-on. */
export const MAX_TILT = 60;

const rad = (deg: number) => (deg * Math.PI) / 180;

export interface Camera {
  /** 3×3 rotation matrix, by rows: Rx(tiltX) · Ry(tiltY) · Rz(rotation). */
  m: number[];
  /** Distance of the viewer from the plane of the element. */
  d: number;
  /** Pivot of the rotation: the center of the front face. */
  cx: number;
  cy: number;
  tiltX: number;
  tiltY: number;
  rotation: number;
}

/** Perspective distance: far enough not to distort, close enough to give depth. */
export function perspectiveDistance(w: number, h: number): number {
  return Math.round(Math.max(w, h) * 3);
}

/**
 * Same conventions as CSS (y downwards, z towards the viewer).
 * Positive tiltY: the face looks right, the left side is visible.
 * Positive tiltX: the face looks up, the bottom side is visible.
 */
export function camera(w: number, h: number, rotation = 0, tiltX = 0, tiltY = 0): Camera {
  const [sx, cx] = [Math.sin(rad(tiltX)), Math.cos(rad(tiltX))];
  const [sy, cy] = [Math.sin(rad(tiltY)), Math.cos(rad(tiltY))];
  const [sz, cz] = [Math.sin(rad(rotation)), Math.cos(rad(rotation))];
  // Ry · Rz
  const a = [cy * cz, -cy * sz, sy, sz, cz, 0, -sy * cz, sy * sz, cy];
  // Rx · (Ry · Rz)
  const m = [
    a[0], a[1], a[2],
    cx * a[3] - sx * a[6], cx * a[4] - sx * a[7], cx * a[5] - sx * a[8],
    sx * a[3] + cx * a[6], sx * a[4] + cx * a[7], sx * a[5] + cx * a[8],
  ];
  return { m, d: perspectiveDistance(w, h), cx: w / 2, cy: h / 2, tiltX, tiltY, rotation };
}

/** The equivalent CSS transform, for a box centered on the pivot. */
export function cssTransform(cam: Camera): string {
  return `perspective(${cam.d}px) rotateX(${cam.tiltX}deg) rotateY(${cam.tiltY}deg) rotateZ(${cam.rotation}deg)`;
}

/** Rotates a vector (without translation): used for the normals. */
export function rotate(cam: Camera, v: Vec3): Vec3 {
  const m = cam.m;
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

/** Point in the element's space (z = 0 on the front face, negative behind) → point rotated around the pivot. */
export function toView(cam: Camera, p: Vec3): Vec3 {
  return rotate(cam, [p[0] - cam.cx, p[1] - cam.cy, p[2]]);
}

/** Rotated point → pixels in the element's box. */
export function toScreen(cam: Camera, q: Vec3): [number, number] {
  const k = cam.d / (cam.d - q[2]);
  return [q[0] * k + cam.cx, q[1] * k + cam.cy];
}

export function project(cam: Camera, p: Vec3): [number, number] {
  return toScreen(cam, toView(cam, p));
}

// ---------------------------------------------------------------- Outlines

/** Point of a closed outline, with the normal facing outwards. */
export interface OutlinePoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

/** Rectangle with circular-arc corners: it matches a CSS border-radius. */
export function roundedRectOutline(x: number, y: number, w: number, h: number, r: number, segments = 14): OutlinePoint[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const out: OutlinePoint[] = [];
  const corners: [number, number, number][] = [
    [x + w - rr, y + rr, -90],
    [x + w - rr, y + h - rr, 0],
    [x + rr, y + h - rr, 90],
    [x + rr, y + rr, 180],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = rad(start + (90 * i) / segments);
      out.push({ x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) });
    }
  }
  return out;
}

/** Control points of the continuous curve used for the watch cases (see squircle in WatchFrame). */
function squircleSegments(x: number, y: number, w: number, h: number, r: number): [number, number][][] {
  const d = Math.min(r * 1.28, w / 2, h / 2);
  const k = d * 0.3;
  const R = x + w, B = y + h;
  return [
    [[R - d, y], [R - k, y], [R, y + k], [R, y + d]],
    [[R, B - d], [R, B - k], [R - k, B], [R - d, B]],
    [[x + d, B], [x + k, B], [x, B - k], [x, B - d]],
    [[x, y + d], [x, y + k], [x + k, y], [x + d, y]],
  ];
}

/** The same outline as squircle(), sampled with the normals. */
export function squircleOutline(x: number, y: number, w: number, h: number, r: number, segments = 16): OutlinePoint[] {
  const out: OutlinePoint[] = [];
  for (const [p0, p1, p2, p3] of squircleSegments(x, y, w, h, r)) {
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, u = 1 - t;
      const px = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
      const py = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
      const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
      const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
      const len = Math.hypot(dx, dy) || 1;
      // Clockwise path on screen: the outside is on the left of the direction.
      out.push({ x: px, y: py, nx: dy / len, ny: -dx / len });
    }
  }
  return out;
}

/** Any polygon, clockwise on screen, with sharp corners. */
export function polygonOutline(points: [number, number][]): OutlinePoint[] {
  const out: OutlinePoint[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
    out.push({ x: a[0], y: a[1], nx, ny }, { x: b[0], y: b[1], nx, ny });
  }
  return out;
}

// ---------------------------------------------------------------- Profiles

/** Section of the edge: how far it is inset from the outline and at what depth (z ≤ 0). */
export interface ProfilePoint {
  inset: number;
  z: number;
}

export interface EdgeOptions {
  /** Total thickness of the body. */
  depth: number;
  /** Radius of the fillet between the side and the front face. */
  front: number;
  /** Radius of the fillet between the side and the back. */
  back: number;
  /** Bulge of the side: how far the middle sticks out from the two edges. */
  bulge?: number;
  /** The mesh continues this far under the front face, so as not to leave gaps. */
  under?: number;
  segments?: number;
  wallSegments?: number;
}

/**
 * Section of a real edge: rounded fillet at the front, slightly bulging side (it
 * catches the light differently along the thickness), fillet at the back.
 * The flat front face starts at `edgeInset(o)` from the outline.
 */
export function edgeProfile(o: EdgeOptions): ProfilePoint[] {
  const bulge = o.bulge ?? 0, segments = o.segments ?? 6, wall = bulge > 0 ? (o.wallSegments ?? 8) : 1;
  const out: ProfilePoint[] = [];
  if (o.under) out.push({ inset: bulge + o.front + o.under, z: 0 });
  for (let i = 0; i <= segments; i++) {
    const a = (Math.PI / 2) * (i / segments);
    out.push({ inset: bulge + o.front * (1 - Math.sin(a)), z: -o.front * (1 - Math.cos(a)) });
  }
  const z0 = -o.front, z1 = -(o.depth - o.back);
  for (let i = 1; i <= wall; i++) {
    const t = -1 + (2 * i) / wall;
    out.push({ inset: bulge * t * t, z: z0 + ((z1 - z0) * i) / wall });
  }
  for (let i = 1; i <= segments; i++) {
    const a = (Math.PI / 2) * (i / segments);
    out.push({ inset: bulge + o.back * (1 - Math.cos(a)), z: z1 - o.back * Math.sin(a) });
  }
  return out;
}

export function edgeInset(o: EdgeOptions): number {
  return (o.bulge ?? 0) + o.front;
}

/** Splits the front fillet where the inset drops below `inset`: first part (towards the face), rest. */
export function splitProfile(profile: ProfilePoint[], inset: number): [ProfilePoint[], ProfilePoint[]] {
  const i = profile.findIndex((p) => p.inset < inset);
  if (i <= 0) return i === 0 ? [[], profile] : [profile, []];
  const a = profile[i - 1], b = profile[i];
  const t = (a.inset - inset) / (a.inset - b.inset);
  const cut = { inset, z: a.z + (b.z - a.z) * t };
  return [[...profile.slice(0, i), cut], [cut, ...profile.slice(i)]];
}

// ---------------------------------------------------------------- Materials

export interface Material {
  light: string;
  base: string;
  dark: string;
  /** 0 matte, 1 mirror. */
  gloss: number;
  /** Solid color, without lighting. */
  flat?: boolean;
}

/** Matte material from a single color. */
export function matte(color: string, gloss = 0.1): Material {
  const c = hex(color);
  return { light: css(mix(c, [255, 255, 255], 0.3)), base: color, dark: css(mix(c, [0, 0, 0], 0.5)), gloss };
}

function hex(c: string): [number, number, number] {
  const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const s = c.replace('#', '');
  const f = s.length === 3 ? s.split('').map((ch) => ch + ch).join('') : s.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(',')})`;
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// Main light from the top left, in front; a second grazing light from the right.
const KEY = norm([-0.38, -0.62, 0.68]);
const HALF = norm([KEY[0], KEY[1], KEY[2] + 1]);
const RIM = norm([0.8, 0.1, 0.25]);

/** Color of a surface given its normal, already rotated towards the viewer. */
export function shade(mat: Material, n: Vec3): string {
  if (mat.flat) return mat.base;
  const dot = (a: Vec3) => n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
  const key = Math.max(0, dot(KEY));
  // Reflection of the surroundings: light towards the top, dark towards the bottom.
  const sky = Math.min(1, Math.max(0, 0.5 - n[1] * 0.6));
  const rim = Math.max(0, dot(RIM)) ** 2;
  const i = Math.min(1, 0.1 + 0.44 * key + 0.24 * sky + 0.12 * rim);
  const [light, base, dark] = [hex(mat.light), hex(mat.base), hex(mat.dark)];
  let c = i < 0.5 ? mix(dark, base, i / 0.5) : mix(base, light, (i - 0.5) / 0.5);
  const spec = Math.max(0, dot(HALF)) ** 16 * mat.gloss;
  c = mix(c, [255, 255, 255], Math.min(0.6, spec * 0.45));
  return css(c);
}

// ---------------------------------------------------------------- Bodies

/** Local frame of a body: `w` is the direction its front face looks at. */
export interface Frame {
  o: Vec3;
  u: Vec3;
  v: Vec3;
  w: Vec3;
}

export const FRONT: Frame = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] };

export interface Solid {
  outline: OutlinePoint[];
  profile: ProfilePoint[];
  material: Material;
  frame?: Frame;
  /** Also draws the solid front face (for bodies without a CSS box on top). */
  cap?: boolean;
  /** Knurling: every other facet of the side is in shadow (watch crown). */
  knurl?: boolean;
}

export interface Face {
  /** x0,y0,x1,y1… in pixels of the element's box. */
  points: number[];
  fill: string;
}

function place(f: Frame, x: number, y: number, z: number): Vec3 {
  return [f.o[0] + f.u[0] * x + f.v[0] * y + f.w[0] * z, f.o[1] + f.u[1] * x + f.v[1] * y + f.w[1] * z, f.o[2] + f.u[2] * x + f.v[2] * y + f.w[2] * z];
}

function direction(f: Frame, x: number, y: number, z: number): Vec3 {
  return [f.u[0] * x + f.v[0] * y + f.w[0] * z, f.u[1] * x + f.v[1] * y + f.w[1] * z, f.u[2] * x + f.v[2] * y + f.w[2] * z];
}

/** Projects a body and returns only the faces turned towards the viewer. */
export function solidFaces(cam: Camera, solid: Solid): Face[] {
  const f = solid.frame ?? FRONT;
  const { outline, profile } = solid;
  const n = outline.length, rings = profile.length;
  const view: Vec3[][] = [];
  const screen: [number, number][][] = [];
  for (let j = 0; j < rings; j++) {
    const pv: Vec3[] = [];
    const ps: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const o = outline[i];
      const q = toView(cam, place(f, o.x - o.nx * profile[j].inset, o.y - o.ny * profile[j].inset, profile[j].z));
      pv.push(q);
      ps.push(toScreen(cam, q));
    }
    view.push(pv);
    screen.push(ps);
  }
  const faces: Face[] = [];
  const visible = (nv: Vec3, p: Vec3) => nv[0] * -p[0] + nv[1] * -p[1] + nv[2] * (cam.d - p[2]) > 0;

  for (let j = 0; j < rings - 1; j++) {
    const dr = profile[j].inset - profile[j + 1].inset;
    const dz = profile[j + 1].z - profile[j].z;
    const len = Math.hypot(dr, dz);
    if (len < 1e-6) continue;
    const nr = -dz / len, nz = dr / len;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      const a = outline[i], b = outline[k];
      if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) continue;
      const mx = a.nx + b.nx, my = a.ny + b.ny;
      const ml = Math.hypot(mx, my) || 1;
      const nv = rotate(cam, norm(direction(f, (mx / ml) * nr, (my / ml) * nr, nz)));
      if (!visible(nv, view[j][i])) continue;
      const p = [screen[j][i], screen[j][k], screen[j + 1][k], screen[j + 1][i]];
      const groove = solid.knurl && i % 2 === 1 && Math.abs(nz) < 0.5;
      faces.push({ points: p.flat(), fill: groove ? css(mix(hex(shade(solid.material, nv)), hex(solid.material.dark), 0.55)) : shade(solid.material, nv) });
    }
  }
  if (solid.cap) {
    const nv = rotate(cam, norm(direction(f, 0, 0, 1)));
    if (visible(nv, view[0][0])) faces.push({ points: screen[0].flat(), fill: shade(solid.material, nv) });
  }
  return faces;
}

/** Average depth of a body: used to draw the farthest ones first. */
export function solidDepth(cam: Camera, solid: Solid): number {
  const f = solid.frame ?? FRONT;
  let sum = 0;
  const zs = [solid.profile[0].z, solid.profile[solid.profile.length - 1].z];
  for (const o of solid.outline) for (const z of zs) sum += toView(cam, place(f, o.x, o.y, z))[2];
  return sum / (solid.outline.length * zs.length);
}

/** Faces → SVG polygons. The stroke of the same color closes the gaps between neighboring polygons. */
export function facesToSvg(faces: Face[]): string {
  const r = (v: number) => Math.round(v * 100) / 100;
  let out = '';
  for (const face of faces) {
    out += `<polygon points="${face.points.map(r).join(' ')}" fill="${face.fill}" stroke="${face.fill}"/>`;
  }
  return out;
}

/**
 * A body ready to be drawn: the sharp polygons and, on top, the same polygons
 * blurred and clipped to the silhouette. The blur removes the steps between one
 * facet and the next without softening the outline.
 */
export function smoothSvg(faces: Face[], id: string, blur: number): string {
  if (!faces.length) return '';
  const polygons = facesToSvg(faces);
  if (!(blur > 0)) return polygons;
  return `<g id="${id}">${polygons}</g><mask id="${id}-m" style="mask-type:alpha"><use href="#${id}"/></mask>`
    + `<g mask="url(#${id}-m)"><use href="#${id}" style="filter:blur(${Math.round(blur * 100) / 100}px)"/></g>`;
}

/** Box that contains the projection of a flat rectangle (for the handles and the checks). */
export function projectedQuad(cam: Camera, w: number, h: number, z = 0): [number, number][] {
  return [project(cam, [0, 0, z]), project(cam, [w, 0, z]), project(cam, [w, h, z]), project(cam, [0, h, z])];
}
