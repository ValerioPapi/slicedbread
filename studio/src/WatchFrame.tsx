// Vector drawing of Apple Watch Series, SE and Ultra. The proportions of case and
// screen come from shared/model.ts (Apple measurements). Our own illustration:
// detailed but not photographic, without Apple artwork.

import { ReactNode } from 'react';
import { WATCH_MODELS, WatchModel, watchBandColor, watchView } from '../shared/model.ts';
import { useSvgUid } from './svgId.ts';

interface Metal {
  light: string;
  base: string;
  dark: string;
  /** Reflection on the edge of the case. */
  edge: string;
  /** How shiny the surface is: 0 matte, 1 mirror. */
  gloss: number;
}

export const METALS: Record<string, Metal> = {
  // Series, aluminum
  'jet-black': { light: '#4a4a50', base: '#141416', dark: '#020203', edge: '#8a8a92', gloss: 1 },
  silver: { light: '#fbfbfc', base: '#dcdee1', dark: '#a9acb1', edge: '#ffffff', gloss: 0.35 },
  'rose-gold': { light: '#fbe6dc', base: '#e9c8b9', dark: '#bd998a', edge: '#fff3ec', gloss: 0.35 },
  'space-gray': { light: '#77777d', base: '#4b4b50', dark: '#2a2a2d', edge: '#9a9aa1', gloss: 0.3 },
  // Series, polished titanium
  'titanium-natural': { light: '#f1eee8', base: '#c4bfb5', dark: '#8d897f', edge: '#ffffff', gloss: 0.85 },
  'titanium-gold': { light: '#f6e6c8', base: '#d8bf93', dark: '#a48a5f', edge: '#fff6e2', gloss: 0.85 },
  'titanium-slate': { light: '#6d6d72', base: '#3d3d41', dark: '#1c1c1e', edge: '#9d9da4', gloss: 0.85 },
  // SE
  midnight: { light: '#4c5058', base: '#23262c', dark: '#0e1013', edge: '#7b808a', gloss: 0.3 },
  starlight: { light: '#fbf5ea', base: '#e6dccb', dark: '#b8ad9a', edge: '#ffffff', gloss: 0.3 },
  // Ultra, brushed titanium
  natural: { light: '#eeebe4', base: '#c9c5bb', dark: '#99958a', edge: '#fbf9f4', gloss: 0.15 },
  black: { light: '#5a5a60', base: '#2c2c30', dark: '#131315', edge: '#77777e', gloss: 0.15 },
};

export const ORANGE = '#ff6a13';

/** Sizes of the two band sections, in the units of the drawing. */
export function bandGeometry(model: WatchModel): { bw: number; bwEnd: number; topEnd: number; botStart: number } {
  const c = WATCH_MODELS[model].caseRect;
  const bw = c.w * (model === 'ultra' ? 0.77 : 0.8);
  return { bw, bwEnd: bw - 14, topEnd: c.y + 44, botStart: c.y + c.h - 44 };
}

/** Rectangle with continuous-curvature corners, like Apple cases. */
export function squircle(x: number, y: number, w: number, h: number, r: number): string {
  const d = Math.min(r * 1.28, w / 2, h / 2);
  const k = d * 0.3;
  const R = x + w, B = y + h;
  return `M${x + d} ${y}H${R - d}C${R - k} ${y} ${R} ${y + k} ${R} ${y + d}V${B - d}C${R} ${B - k} ${R - k} ${B} ${R - d} ${B}H${x + d}C${x + k} ${B} ${x} ${B - k} ${x} ${B - d}V${y + d}C${x} ${y + k} ${x + k} ${y} ${x + d} ${y}Z`;
}

function lines(x: number, y: number, w: number, h: number, count: number): ReactNode {
  const step = h / (count + 1);
  return Array.from({ length: count }, (_, i) => (
    <g key={i}>
      <rect x={x} y={y + step * (i + 1) - 0.7} width={w} height={1.1} fill="#000" opacity={0.34} />
      <rect x={x} y={y + step * (i + 1) + 0.4} width={w} height={0.7} fill="#fff" opacity={0.18} />
    </g>
  ));
}

interface Props {
  model: WatchModel;
  finish: string;
  band: string;
  bandColor?: string;
  uid: string;
  shadow: boolean;
}

export function WatchArt({ model, finish, band, bandColor, uid, shadow }: Props) {
  const spec = WATCH_MODELS[model];
  const view = watchView(model, band);
  const metal = METALS[finish] ?? METALS.silver;
  const color = bandColor || watchBandColor(model, finish, band);
  const c = spec.caseRect;
  const s = spec.screenRect;
  const cx = c.x + c.w / 2;
  const right = c.x + c.w;
  const scope = useSvgUid(uid);
  const id = (n: string) => `${scope}-${n}`;
  const url = (n: string) => `url(#${id(n)})`;

  // ---- Band: two sections that come out of the case and taper.
  const { bw, bwEnd, topEnd, botStart } = bandGeometry(model);
  const seg = (y0: number, y1: number, w0: number, w1: number) =>
    `M${cx - w0 / 2} ${y0}H${cx + w0 / 2}L${cx + w1 / 2} ${y1}H${cx - w1 / 2}Z`;
  const segments = [
    { key: 'top', d: seg(0, topEnd, bwEnd, bw), y: 0, h: topEnd, far: 'top' as const },
    { key: 'bot', d: seg(botStart, spec.view.h, bw, bwEnd), y: botStart, h: spec.view.h - botStart, far: 'bottom' as const },
  ];
  const fabric = band === 'sport-loop' || band === 'trail' || band === 'alpine' || band === 'braided';
  const patternFor: Record<string, string | undefined> = {
    'sport-loop': 'weave', trail: 'weave', braided: 'braid', milanese: 'mesh', alpine: 'ribs', ocean: 'cells',
  };
  const pattern = patternFor[band];
  const glass = spec.glassInset;

  return (
    <svg
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      width="100%"
      height="100%"
      style={{ position: 'absolute', inset: 0, display: 'block', overflow: 'visible', filter: shadow ? 'drop-shadow(0 16px 20px rgba(0,0,0,.3)) drop-shadow(0 3px 5px rgba(0,0,0,.22))' : undefined }}
    >
      <defs>
        {/* Metal: dark edges and light on the sides, like a cylinder seen from the front */}
        <linearGradient id={id('mh')} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={metal.dark} />
          <stop offset="0.07" stopColor={metal.light} />
          <stop offset="0.22" stopColor={metal.base} />
          <stop offset="0.78" stopColor={metal.base} />
          <stop offset="0.93" stopColor={metal.light} />
          <stop offset="1" stopColor={metal.dark} />
        </linearGradient>
        <linearGradient id={id('mv')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.3 + metal.gloss * 0.25} />
          <stop offset="0.16" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={0.3} />
        </linearGradient>
        {/* Crown and buttons: horizontal cylinders, light from above */}
        <linearGradient id={id('cv')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={metal.dark} />
          <stop offset="0.18" stopColor={metal.light} />
          <stop offset="0.5" stopColor={metal.base} />
          <stop offset="0.86" stopColor={metal.dark} />
          <stop offset="1" stopColor="#000" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={id('glass')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.2} />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity={0.05} />
        </linearGradient>
        {/* Band: volume on the sides */}
        <linearGradient id={id('bh')} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.38" />
          <stop offset="0.09" stopColor="#fff" stopOpacity={fabric ? 0.06 : 0.16} />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="0.93" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.42" />
        </linearGradient>
        {/* The band recedes and darkens towards the end, and under the case */}
        <linearGradient id={id('ftop')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.34" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="0.68" stopColor="#000" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0.4" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={id('fbot')} x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.34" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="0.68" stopColor="#000" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0.4" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <pattern id={id('weave')} width="6" height="5" patternUnits="userSpaceOnUse">
          <rect width="6" height="5" fill="#000" opacity="0.05" />
          <rect x="0" y="0" width="3" height="2.2" rx="0.6" fill="#000" opacity="0.2" />
          <rect x="3" y="2.5" width="3" height="2.2" rx="0.6" fill="#000" opacity="0.2" />
          <rect x="3" y="0" width="3" height="1" fill="#fff" opacity="0.1" />
        </pattern>
        <pattern id={id('braid')} width="18" height="13" patternUnits="userSpaceOnUse">
          <path d="M0 0 9 6.5 18 0M0 6.5 9 13 18 6.5M0 13 9 19.5 18 13" fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth="2.4" />
          <path d="M0 3 9 9.5 18 3M0 9.5 9 16 18 9.5M0 -3.5 9 3 18 -3.5" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="1.4" />
        </pattern>
        <pattern id={id('mesh')} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 0 6 6M6 0 0 6" stroke="#000" strokeOpacity="0.42" strokeWidth="1.1" />
          <path d="M0 3 3 0M3 6 6 3" stroke="#fff" strokeOpacity="0.28" strokeWidth="0.8" />
        </pattern>
        <pattern id={id('ribs')} width="10" height="23" patternUnits="userSpaceOnUse">
          <rect y="0" width="10" height="9" fill="#000" opacity="0.2" />
          <rect y="9" width="10" height="1.4" fill="#fff" opacity="0.22" />
          <rect y="21.6" width="10" height="1.4" fill="#000" opacity="0.18" />
        </pattern>
        <pattern id={id('cells')} x={cx - bw / 2} width={bw / 2} height="30" patternUnits="userSpaceOnUse">
          <rect x="9" y="5" width={bw / 2 - 18} height="20" rx="9.5" fill="#000" opacity="0.34" />
          <rect x="9" y="5" width={bw / 2 - 18} height="20" rx="9.5" fill="none" stroke="#fff" strokeOpacity="0.2" strokeWidth="1" />
        </pattern>
        {segments.map((g) => <clipPath key={g.key} id={id(`clip-${g.key}`)}><path d={g.d} /></clipPath>)}
      </defs>

      {band !== 'none' && segments.map((g) => (
        <g key={g.key} clipPath={url(`clip-${g.key}`)}>
          <rect x={cx - bw / 2} y={g.y} width={bw} height={g.h} fill={color} />
          {pattern && <rect x={cx - bw / 2} y={g.y} width={bw} height={g.h} fill={url(pattern)} />}
          {band === 'milanese' && <rect x={cx - bw / 2} y={g.y} width={bw} height={g.h} fill={url('mh')} opacity={0.28} />}
          {/* Stitched edges of the fabric bands */}
          {fabric && [-1, 1].map((side) => (
            <path key={side} d={g.far === 'top' ? `M${cx + side * (bwEnd / 2 - 8)} 0L${cx + side * (bw / 2 - 8)} ${topEnd}` : `M${cx + side * (bw / 2 - 8)} ${botStart}L${cx + side * (bwEnd / 2 - 8)} ${spec.view.h}`}
              stroke={band === 'trail' ? '#fff' : '#000'} strokeOpacity={band === 'trail' ? 0.45 : 0.2} strokeWidth={band === 'trail' ? 3 : 1.6} fill="none" />
          ))}
          <rect x={cx - bw / 2} y={g.y} width={bw} height={g.h} fill={url('bh')} />
          <rect x={cx - bw / 2} y={g.y} width={bw} height={g.h} fill={url(g.far === 'top' ? 'ftop' : 'fbot')} />
        </g>
      ))}
      {band === 'sport' && [0, 1, 2, 3].map((i) => (
        <g key={i}>
          <ellipse cx={cx} cy={c.y + c.h + 26 + i * 22} rx={6.5} ry={5.2} fill="#000" opacity={0.42} />
          <ellipse cx={cx} cy={c.y + c.h + 27.4 + i * 22} rx={6.5} ry={5.2} fill="none" stroke="#fff" strokeOpacity={0.16} strokeWidth={0.9} />
        </g>
      ))}
      {band === 'trail' && (
        <g>
          <rect x={cx - 27} y={spec.view.h - 46} width={54} height={20} rx={4} fill={ORANGE} />
          <rect x={cx - 27} y={spec.view.h - 46} width={54} height={20} rx={4} fill={url('bh')} />
        </g>
      )}
      {band === 'alpine' && (
        <g>
          {/* Titanium G-hook */}
          <rect x={cx - 34} y={c.y + c.h + 44} width={68} height={15} rx={5} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
          <rect x={cx - 22} y={c.y + c.h + 48.5} width={44} height={6} rx={3} fill="#000" opacity={0.3} />
        </g>
      )}

      {model === 'ultra' ? (
        <>
          {/* Action button */}
          <rect x={c.x - 5} y={c.y + 92} width={12} height={110} rx={6} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
          <rect x={c.x - 9} y={c.y + 104} width={11} height={86} rx={5.5} fill={ORANGE} />
          <rect x={c.x - 9} y={c.y + 104} width={4} height={86} rx={2} fill="#fff" opacity={0.28} />
          {/* Side guard with crown and button */}
          <path d={`M${right - 6} ${c.y + 52}C${right + 14} ${c.y + 52} ${right + 22} ${c.y + 62} ${right + 22} ${c.y + 80}V${c.y + 214}C${right + 22} ${c.y + 232} ${right + 14} ${c.y + 242} ${right - 6} ${c.y + 242}Z`} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
          <rect x={right + 11} y={c.y + 72} width={18} height={60} rx={6} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
          {lines(right + 14, c.y + 72, 15, 60, 13)}
          <rect x={right + 10} y={c.y + 73} width={3.6} height={58} rx={1.4} fill={ORANGE} />
          <rect x={right + 15} y={c.y + 152} width={8.5} height={70} rx={4.25} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
        </>
      ) : (
        <>
          {/* Digital Crown */}
          <rect x={right - 4} y={c.y + c.h * 0.215 + 5} width={7} height={42} rx={2} fill={metal.dark} />
          <rect x={right + 1} y={c.y + c.h * 0.215} width={15} height={52} rx={5.5} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
          {lines(right + 2, c.y + c.h * 0.215, 11, 52, 12)}
          <rect x={right + 12.5} y={c.y + c.h * 0.215 + 3} width={3} height={46} rx={1.5} fill={metal.light} opacity={0.55} />
          {/* Side button */}
          <rect x={right - 2} y={c.y + c.h * 0.5} width={6.5} height={64} rx={3.25} fill={url('cv')} stroke={metal.dark} strokeWidth={0.8} />
        </>
      )}

      {/* Case */}
      <path d={squircle(c.x, c.y, c.w, c.h, c.r)} fill={url('mh')} />
      <path d={squircle(c.x, c.y, c.w, c.h, c.r)} fill={url('mv')} />
      <path d={squircle(c.x, c.y, c.w, c.h, c.r)} fill="none" stroke={metal.dark} strokeWidth={1} opacity={0.7} />
      <path d={squircle(c.x + 1.6, c.y + 1.6, c.w - 3.2, c.h - 3.2, c.r - 1.6)} fill="none" stroke={metal.edge} strokeWidth={1.3} opacity={0.5 + metal.gloss * 0.4} />
      {model === 'ultra' && (
        <>
          {/* Flat raised edge around the sapphire */}
          <path d={squircle(c.x + 6, c.y + 6, c.w - 12, c.h - 12, c.r - 6)} fill={metal.base} stroke={metal.dark} strokeWidth={0.9} />
          <path d={squircle(c.x + 7.5, c.y + 7.5, c.w - 15, c.h - 15, c.r - 7.5)} fill="none" stroke={metal.edge} strokeWidth={1} opacity={0.6} />
        </>
      )}
      {/* Glass: black ring around the screen, with a light reflection */}
      <path d={squircle(c.x + glass, c.y + glass, c.w - 2 * glass, c.h - 2 * glass, c.r - glass)} fill="#030304" />
      <path fillRule="evenodd" d={`${squircle(c.x + glass, c.y + glass, c.w - 2 * glass, c.h - 2 * glass, c.r - glass)}${squircle(s.x, s.y, s.w, s.h, s.r)}`} fill={url('glass')} />
      <path d={squircle(c.x + glass, c.y + glass, c.w - 2 * glass, c.h - 2 * glass, c.r - glass)} fill="none" stroke="#fff" strokeOpacity={0.1} strokeWidth={0.8} />
    </svg>
  );
}
