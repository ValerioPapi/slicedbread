// Devices tilted in space. The body (edge, corners, buttons) is a mesh projected by
// shared/solid.ts and drawn in SVG; the face with the capture is an HTML box with
// the same transform in CSS.

import { CSSProperties, ReactNode, useMemo } from 'react';
import { WATCH_MODELS, WatchModel, watchBandColor, watchView } from '../shared/model.ts';
import {
  Camera, EdgeOptions, Frame, Material, Solid, camera, cssTransform, edgeInset, edgeProfile, matte, polygonOutline, roundedRectOutline,
  smoothSvg, solidDepth, solidFaces, splitProfile, squircleOutline, rotate,
} from '../shared/solid.ts';
import { METALS, ORANGE, WatchArt, bandGeometry, squircle } from './WatchFrame.tsx';
import { useSvgUid } from './svgId.ts';

/** Metal of the edge for each phone frame. */
const PHONE_METALS: Record<string, Material> = {
  black: { light: '#8a8a93', base: '#3a3a40', dark: '#0d0d0f', gloss: 0.6 },
  silver: { light: '#fafafb', base: '#c6c8cc', dark: '#7b7d84', gloss: 0.6 },
  gold: { light: '#fbf0dc', base: '#d3bf9d', dark: '#8c7654', gloss: 0.6 },
};

/** Section of the phone edge. iPhone 16 Pro Max: 8.25 mm thick by 77.6 wide; iPad Pro 13″: 5.1 by 215. */
export function phoneEdge(w: number, tablet: boolean): EdgeOptions {
  const depth = w * (tablet ? 0.026 : 0.106);
  const front = w * (tablet ? 0.005 : 0.011);
  return { depth, front, back: front * 1.6, bulge: w * (tablet ? 0.001 : 0.0032), under: Math.max(2, front * 0.6) };
}

/** Side buttons of an iPhone, in fractions of the height: [center, length]. */
const LEFT_BUTTONS: [number, number][] = [[0.192, 0.036], [0.272, 0.062], [0.352, 0.062]];
const RIGHT_BUTTONS: [number, number][] = [[0.315, 0.098]];

/**
 * A body that sticks out from a side (button, crown). `y0`…`y1` along the side,
 * `thick` across the thickness, `out` how far it sticks out, `zc` the depth of its center.
 */
function sideSolid(side: 'left' | 'right', wallX: number, y0: number, y1: number, zc: number, thick: number, out: number, material: Material, radius?: number, sink = 2, knurl = false): Solid {
  const len = y1 - y0;
  const r = radius ?? Math.min(len, thick) / 2;
  const front = Math.min(out * 0.55, r * 0.6);
  const frame: Frame = side === 'left'
    ? { o: [wallX - out, (y0 + y1) / 2, zc], u: [0, 0, 1], v: [0, 1, 0], w: [-1, 0, 0] }
    : { o: [wallX + out, (y0 + y1) / 2, zc], u: [0, 1, 0], v: [0, 0, 1], w: [1, 0, 0] };
  return {
    outline: side === 'left' ? roundedRectOutline(-thick / 2, -len / 2, thick, len, r, knurl ? 14 : 8) : roundedRectOutline(-len / 2, -thick / 2, len, thick, r, knurl ? 14 : 8),
    profile: edgeProfile({ depth: out + sink, front, back: 0, segments: 4 }),
    material,
    frame,
    cap: true,
    knurl,
  };
}

function phoneSolids(w: number, h: number, radius: number, material: Material, tablet: boolean): Solid[] {
  const edge = phoneEdge(w, tablet);
  const solids: Solid[] = [{ outline: roundedRectOutline(0, 0, w, h, radius, 30), profile: edgeProfile(edge), material }];
  if (tablet) return solids;
  const out = w * 0.0052, thick = edge.depth * 0.36, zc = -edge.depth / 2;
  for (const [c, len] of LEFT_BUTTONS) solids.push(sideSolid('left', 0, h * (c - len / 2), h * (c + len / 2), zc, thick, out, material));
  for (const [c, len] of RIGHT_BUTTONS) solids.push(sideSolid('right', w, h * (c - len / 2), h * (c + len / 2), zc, thick, out, material));
  return solids;
}

/**
 * Draws the bodies from the farthest to the closest. A body that sticks out from a
 * side appears only if that side is turned towards the viewer.
 */
export function solidsMarkup(cam: Camera, solids: Solid[], uid: string, blur: number): string {
  const visible = solids.filter((s) => !s.frame || !s.cap || rotate(cam, s.frame.w)[2] > 0.02);
  const sorted = visible.map((s, i) => ({ s, i, z: s.frame ? solidDepth(cam, s) : -Infinity })).sort((a, b) => a.z - b.z || a.i - b.i);
  return sorted.map(({ s, i }) => smoothSvg(solidFaces(cam, s), `${uid}-${i}`, s.knurl ? 0 : blur)).join('');
}

export function SolidLayer({ w, h, markup }: { w: number; h: number; markup: string }) {
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', display: 'block' }}
      strokeWidth={0.75}
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

/** Style of a flat box placed at depth `z` (0 = front face), with the pivot on the center of the element. */
export function planeStyle(cam: Camera, rect: { x: number; y: number; w: number; h: number }, z = 0): CSSProperties {
  return {
    position: 'absolute',
    left: rect.x,
    top: rect.y,
    width: rect.w,
    height: rect.h,
    transform: `${cssTransform(cam)}${z ? ` translateZ(${z}px)` : ''}`,
    transformOrigin: `${cam.cx - rect.x}px ${cam.cy - rect.y}px 0`,
    backfaceVisibility: 'hidden',
  };
}

export function dropShadow(w: number, strength = 1): string {
  return `drop-shadow(0 ${w * 0.045}px ${w * 0.05}px rgba(0,0,0,${0.36 * strength})) drop-shadow(0 ${w * 0.01}px ${w * 0.012}px rgba(0,0,0,${0.22 * strength}))`;
}

interface PhoneProps {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  opacity: number;
  bezel: string;
  shadow: boolean;
  tablet: boolean;
  /** Thickness of the frame around the screen. */
  frame: number;
  /** Outer radius of the body. */
  radius: number;
  body: string;
  edge: string;
  /** The screen, already sized: it is placed inside the frame. */
  children: ReactNode;
}

export function Phone3D(p: PhoneProps) {
  const { w, h } = p;
  const cam = useMemo(() => camera(w, h, p.rotation, p.tiltX, p.tiltY), [w, h, p.rotation, p.tiltX, p.tiltY]);
  const uid = useSvgUid(`s-${p.id}`);
  const markup = useMemo(
    () => solidsMarkup(cam, phoneSolids(w, h, p.radius, PHONE_METALS[p.bezel] ?? PHONE_METALS.black, p.tablet), uid, w * 0.0028),
    [cam, w, h, p.radius, p.bezel, p.tablet, uid],
  );
  const fillet = edgeInset(phoneEdge(w, p.tablet));
  return (
    <div
      data-el={p.id}
      data-type="device"
      style={{ position: 'absolute', left: p.x, top: p.y, width: w, height: h, opacity: p.opacity, filter: p.shadow ? dropShadow(w) : undefined }}
    >
      <SolidLayer w={w} h={h} markup={markup} />
      <div
        style={{
          ...planeStyle(cam, { x: fillet, y: fillet, w: w - 2 * fillet, h: h - 2 * fillet }),
          borderRadius: p.radius - fillet,
          background: p.body,
          boxShadow: `inset 0 0 0 ${Math.max(1, p.frame * 0.1)}px ${p.edge}`,
        }}
      >
        <div style={{ position: 'absolute', left: p.frame - fillet, top: p.frame - fillet }}>{p.children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Apple Watch

/** Thickness and section of the case, in the units of the drawing (see WATCH_MODELS). */
const WATCH_BODY: Record<WatchModel, { depth: number; front: number; back: number; bulge: number }> = {
  // Series 11 46 mm: 9.7 mm thick by 39 wide, round sides.
  series: { depth: 62, front: 15, back: 24, bulge: 3.5 },
  // SE 44 mm: 10.7 by 38.
  se: { depth: 66, front: 17, back: 24, bulge: 3.5 },
  // Ultra 49 mm: 12 by 44 (without the sensor dome), flat sides and raised edge.
  ultra: { depth: 70, front: 4.5, back: 14, bulge: 1.5 },
};

const GLASS: Material = { light: '#4a4a52', base: '#09090b', dark: '#000000', gloss: 1 };

interface WatchProps {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  opacity: number;
  shadow: boolean;
  model: WatchModel;
  finish: string;
  band: string;
  bandColor?: string;
  /** The screen, already positioned in the element's box. */
  children: ReactNode;
}

interface WatchLayers {
  straps: string;
  body: string;
  faceClip: string;
  bandZ: number;
}

function watchLayers(cam: Camera, p: WatchProps, uid: string): WatchLayers {
  const spec = WATCH_MODELS[p.model];
  const view = watchView(p.model, p.band);
  const k = p.w / view.w;
  const X = (ax: number) => (ax - view.x) * k;
  const Y = (ay: number) => (ay - view.y) * k;
  const c = spec.caseRect;
  const b = WATCH_BODY[p.model];
  const metal: Material = METALS[p.finish] ?? METALS.silver;
  const depth = b.depth * k;
  const edge: EdgeOptions = { depth, front: b.front * k, back: b.back * k, bulge: b.bulge * k, under: 5 * k, segments: 8 };
  const outline = squircleOutline(X(c.x), Y(c.y), c.w * k, c.h * k, c.r * k, 22);
  const profile = edgeProfile(edge);
  // The glass curves beyond the flat part: the first stretch of the fillet is black.
  const [glass, shell] = splitProfile(profile, spec.glassInset * k);
  const solids: Solid[] = [];
  if (glass.length > 1) solids.push({ outline, profile: glass, material: GLASS });
  if (shell.length > 1) solids.push({ outline, profile: shell, material: metal });

  const right = X(c.x + c.w), left = X(c.x);
  const zc = -depth * 0.5;
  const side = (s: 'left' | 'right', y0: number, y1: number, thick: number, out: number, material: Material, radius?: number, knurl = false) =>
    solids.push(sideSolid(s, s === 'left' ? left : right, Y(c.y + y0), Y(c.y + y1), zc, thick * k, out * k, material, radius === undefined ? undefined : radius * k, (b.bulge + 3) * k, knurl));
  if (p.model === 'ultra') {
    side('left', 92, 202, b.depth * 0.36, 6, metal);
    side('left', 104, 190, b.depth * 0.25, 9.5, { light: '#ffb07a', base: ORANGE, dark: '#b3440a', gloss: 0.3 });
    side('right', 52, 242, b.depth * 0.82, 21, metal, 20);
    side('right', 72, 132, Math.min(60, b.depth * 0.7), 29, metal, undefined, true);
    side('right', 152, 222, b.depth * 0.24, 24, metal);
  } else {
    const top = c.h * 0.215;
    side('right', top, top + 52, Math.min(52, b.depth * 0.74), 16, metal, undefined, true);
    side('right', c.h * 0.5, c.h * 0.5 + 64, b.depth * 0.24, 4.5, metal);
  }

  // Band: two thin slabs at half the thickness of the case.
  const bandZ = -depth * 0.42;
  let straps = '';
  if (p.band !== 'none') {
    const g = bandGeometry(p.model);
    const cx = c.x + c.w / 2;
    const material = matte(p.bandColor || watchBandColor(p.model, p.finish, p.band), p.band === 'milanese' ? 0.5 : 0.1);
    const strapProfile = edgeProfile({ depth: 8 * k, front: 1.6 * k, back: 2.4 * k, segments: 3 });
    const strap = (y0: number, y1: number, w0: number, w1: number): Solid => ({
      outline: polygonOutline([[X(cx - w0 / 2), Y(y0)], [X(cx + w0 / 2), Y(y0)], [X(cx + w1 / 2), Y(y1)], [X(cx - w1 / 2), Y(y1)]]),
      profile: strapProfile,
      material,
      frame: { o: [0, 0, bandZ], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] },
    });
    straps = [strap(0, g.topEnd, g.bwEnd, g.bw), strap(g.botStart, spec.view.h, g.bw, g.bwEnd)].map((s, i) => smoothSvg(solidFaces(cam, s), `${uid}-b${i}`, 0)).join('');
  }

  const inset = (b.front + b.bulge);
  return {
    straps,
    body: solidsMarkup(cam, solids, uid, p.w * 0.0045),
    faceClip: squircle(X(c.x + inset), Y(c.y + inset), (c.w - 2 * inset) * k, (c.h - 2 * inset) * k, (c.r - inset) * k),
    bandZ,
  };
}

export function Watch3D(p: WatchProps) {
  const { w, h } = p;
  const cam = useMemo(() => camera(w, h, p.rotation, p.tiltX, p.tiltY), [w, h, p.rotation, p.tiltX, p.tiltY]);
  const uid = useSvgUid(`s-${p.id}`);
  const layers = useMemo(() => watchLayers(cam, p, uid), [cam, w, h, p.model, p.finish, p.band, p.bandColor, uid]);
  const box = { x: 0, y: 0, w, h };
  const art = (uid: string) => <WatchArt model={p.model} finish={p.finish} band={p.band} bandColor={p.bandColor} uid={uid} shadow={false} />;
  return (
    <div
      data-el={p.id}
      data-type="device"
      style={{ position: 'absolute', left: p.x, top: p.y, width: w, height: h, opacity: p.opacity, filter: p.shadow ? dropShadow(w, 0.85) : undefined }}
    >
      {layers.straps && <SolidLayer w={w} h={h} markup={layers.straps} />}
      {/* Band, crown and buttons seen flat, at half thickness */}
      <div style={planeStyle(cam, box, layers.bandZ)}>{art(`w-${p.id}-b`)}</div>
      <SolidLayer w={w} h={h} markup={layers.body} />
      {/* Front face: glass and screen */}
      <div style={{ ...planeStyle(cam, box), clipPath: `path('${layers.faceClip}')` }}>
        {art(`w-${p.id}-f`)}
        {p.children}
      </div>
    </div>
  );
}
