// Project model. A single copy of the layout (frames + elements) applies to all
// languages; texts and captures are indexed by language.

import { Lang, getLang, t } from './i18n.ts';

export interface Format {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const FORMATS: Record<string, Format> = {
  'iphone-6.9': { id: 'iphone-6.9', label: 'iPhone 6.9″', width: 1320, height: 2868 },
  'iphone-6.5': { id: 'iphone-6.5', label: 'iPhone 6.5″', width: 1284, height: 2778 },
  'iphone-6.3': { id: 'iphone-6.3', label: 'iPhone 6.3″', width: 1206, height: 2622 },
  'ipad-13': { id: 'ipad-13', label: 'iPad 13″', width: 2064, height: 2752 },
};

export interface GradientStop {
  color: string;
  pos: number; // 0..100
}

export type Fill =
  | { type: 'solid'; color: string }
  | { type: 'linear'; angle: number; stops: GradientStop[] }
  /** From the center to the edges of the box. Colors accept #rrggbbaa: a transparent last one gives a glow. */
  | { type: 'radial'; stops: GradientStop[] };

export interface Frame {
  id: string;
  name: string;
}

interface ElementBase {
  id: string;
  name: string;
  /** Coordinates in the continuous composition, in output pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  hidden?: boolean;
  locked?: boolean;
  /** Elements with the same value are selected and moved together. */
  group?: string;
}

export interface TextElement extends ElementBase {
  type: 'text';
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  lineHeight: number;
  letterSpacing: number;
  /** The text crosses the edge between two images on purpose. */
  allowSplit?: boolean;
  /** If present, the words written between asterisks (*like this*) take this color. */
  accentColor?: string;
  /** Colored box behind the words between asterisks, like a highlighter. */
  accentBackground?: string;
  /** Words between asterisks in italics. */
  accentItalic?: boolean;
  /** The whole text in italics. */
  italic?: boolean;
  /** Fill behind each line, like a label: it follows the lines even when the text wraps. */
  highlight?: TextHighlight;
  /** Outline of the letters. */
  strokeColor?: string;
  strokeWidth?: number;
  /** Shadow of the letters (#rrggbbaa for transparency). */
  textShadow?: DropShadow;
  /**
   * Reduces the font size until the text fits the box, without going below
   * `minFontSize`. It applies language by language: German may come out smaller.
   */
  autoFit?: boolean;
  minFontSize?: number;
}

/** Pixel sizes at the nominal font size: with fitting they shrink together with the text. */
export interface TextHighlight {
  color: string;
  padX: number;
  padY: number;
  radius: number;
}

export type Bezel = 'black' | 'silver' | 'gold' | 'none';

export type DeviceKind = 'phone' | 'watch';

export interface DeviceElement extends ElementBase {
  type: 'device';
  /** Missing = phone. */
  device?: DeviceKind;
  /** Watch only. Missing = ultra. */
  watchModel?: WatchModel;
  /** Case finish (see WATCH_FINISHES). */
  watchFinish?: string;
  /** Band type (see WATCH_BANDS). */
  band?: string;
  /** Band color; missing = matched to the case. */
  bandColor?: string;
  /** Stable name of the scene whose capture fills the screen. */
  scene: string;
  bezel: Bezel;
  shadow: boolean;
  /** Tilt in space, in degrees (see shared/solid.ts). Missing = facing front. */
  tiltX?: number;
  tiltY?: number;
}

export interface ImageElement extends ElementBase {
  type: 'image';
  /** File shared by all languages, relative to the project folder. */
  file: string;
  fit: 'cover' | 'contain';
  radius: number;
  /** Shadow that follows the outline: with a cutout PNG it is the shadow of the object. */
  dropShadow?: DropShadow;
  flipX?: boolean;
}

export type ShapeKind = 'rect' | 'ellipse' | 'pill' | 'triangle' | 'polygon' | 'star' | 'seal' | 'ring' | 'arc' | 'arrow' | 'wave' | 'blob' | 'bubble';

export interface DropShadow {
  /** Accepts #rrggbbaa. */
  color: string;
  blur: number;
  y: number;
}

export interface ShapeElement extends ElementBase {
  type: 'shape';
  fill: Fill;
  radius: number;
  /** Legacy shape: used when `shape` is missing. */
  ellipse?: boolean;
  /** Missing = rectangle (or ellipse if `ellipse`). See shared/shapes.ts. */
  shape?: ShapeKind;
  /** Sides, points, teeth, waves or variant, depending on the shape. */
  points?: number;
  /** 0..100: thickness, inset of the points, wave height, depending on the shape. */
  amount?: number;
  /** Arc span in degrees. */
  sweep?: number;
  /** Blur in pixels: soft edges, for glows and lights. */
  blur?: number;
  strokeColor?: string;
  strokeWidth?: number;
  dropShadow?: DropShadow;
}

export function shapeKindOf(el: Pick<ShapeElement, 'shape' | 'ellipse'>): ShapeKind {
  return el.shape ?? (el.ellipse ? 'ellipse' : 'rect');
}

/** Enlarged crop of a capture: it highlights a detail of the screen. */
export interface LensElement extends ElementBase {
  type: 'lens';
  /** Capture shown, one image per language as in the devices. */
  scene: string;
  /** Point of the capture at the center of the magnifier, 0..1. */
  focusX: number;
  focusY: number;
  /** 1 = the whole capture is as wide as the magnifier; 3 = a third of it is visible. */
  zoom: number;
  radius: number;
  ellipse?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
  shadow: boolean;
}

export interface GraphicElement extends ElementBase {
  type: 'graphic';
  /** Identifier in the shared/graphics.ts library. */
  graphic: string;
  color: string;
  flipX?: boolean;
}

/** Box in fractions (0..1) of the width and height of a capture. */
export interface SourceRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Piece of a capture lifted and laid over the composition: a card, a button, a list
 * row. With `anchor` the piece follows, language by language, the box with that
 * name saved with the capture (see CaptureInfo.anchors): if the card sits lower in
 * German, the cutout follows it. Without an anchor, the sx, sy, sw, sh box applies,
 * the same for all languages.
 */
export interface CutoutElement extends ElementBase {
  type: 'cutout';
  scene: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  anchor?: string;
  /** Margin around the anchor, as a fraction of the capture width. */
  pad?: number;
  radius: number;
  ellipse?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
  dropShadow?: DropShadow;
  /** Tilt in space, as for the devices. */
  tiltX?: number;
  tiltY?: number;
  /** The cutout crosses the edge between two images on purpose. */
  allowSplit?: boolean;
}

export type Element = TextElement | DeviceElement | ImageElement | ShapeElement | GraphicElement | LensElement | CutoutElement;
export type ElementType = Element['type'];

export interface CaptureInfo {
  file: string; // relative to the project folder
  width: number;
  height: number;
  sha: string;
  updatedAt: string;
  /** Language declared by the source (folder, simulator), if known. */
  declaredLocale?: string;
  origin?: string;
  /**
   * Named boxes of the interface elements in this capture, in fractions 0..1. They
   * come from the UI test (accessibility identifiers) or are marked by hand; cutouts
   * use them to follow the elements in every language.
   */
  anchors?: Record<string, SourceRect>;
}

export interface CustomFont {
  family: string;
  file: string;
}

/** Image behind all the layers, above the background color. See shared/background.ts. */
export interface BackgroundImage {
  /** File shared by all languages, relative to the project folder (assets/…). */
  file: string;
  /** Pixels of the file: used to keep the proportions and to report an excessive enlargement. */
  width: number;
  height: number;
  /** Box in the composition; with `repeat` it refers to the first image. */
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  /** The same image, in the same position, behind every screenshot. */
  repeat: boolean;
}

export interface Project {
  schema: 1;
  id: string;
  name: string;
  /** Project kept as a starting template: it appears in "New project", not among the projects. */
  template?: boolean;
  revision: number;
  format: string;
  frames: Frame[];
  /** Gap between the crops in the composition, compensated in the export. */
  cropGap: number;
  sourceLocale: string;
  locales: string[];
  scenes: string[];
  background: Fill;
  backgroundImage?: BackgroundImage;
  /** The order is the stacking order: the last one is on top. */
  elements: Element[];
  /**
   * Tweaks for a single language, per element: localeLayout[language][id].
   * Position as an offset from the shared layout (dx, dy), the rest as a value.
   * See shared/resolve.ts.
   */
  localeLayout?: Record<string, Record<string, LayoutPatch>>;
  /** Warnings from the checks that were reviewed and accepted: "code:element[:language]". */
  acceptedIssues?: string[];
  texts: Record<string, Record<string, string>>;
  captures: Record<string, Record<string, CaptureInfo>>;
  fonts: CustomFont[];
  /** What comes from the starting template: the checks use it to say what is still to be changed. */
  starter?: Starter;
}

export interface Starter {
  /** Built-in template the project was created from. */
  template: string;
  /** Invented data (awards, numbers, brands, reviews) in all the template languages: they block the export. */
  claims: string[];
  /** The other texts of the template: only a warning. */
  copy: string[];
  /** Piece of capture shown by cutouts [sx, sy, sw, sh] and magnifiers [focusX, focusY, zoom], aimed at the demo. */
  regions: Record<string, number[]>;
}

/** The piece of capture that a cutout or a magnifier shows. */
export function regionOf(el: CutoutElement | LensElement): number[] {
  return el.type === 'cutout' ? [el.sx, el.sy, el.sw, el.sh] : [el.focusX, el.focusY, el.zoom];
}

export interface LayoutPatch {
  dx?: number;
  dy?: number;
  w?: number;
  h?: number;
  rotation?: number;
  fontSize?: number;
  hidden?: boolean;
}

export const LAYOUT_KEYS = ['dx', 'dy', 'w', 'h', 'rotation', 'fontSize', 'hidden'] as const;

/** Elements that show a capture. */
export function usesCapture(el: Element): el is DeviceElement | LensElement | CutoutElement {
  return el.type === 'device' || el.type === 'lens' || el.type === 'cutout';
}

export function formatOf(p: Project): Format {
  return FORMATS[p.format] ?? FORMATS['iphone-6.9'];
}

/**
 * Gap that the iPhone App Store app shows between two screenshots on the product
 * page, converted to the pixels of the format: 10 pt on images about 253 pt wide
 * (measured on December 3, 2026 on an iPhone 14 Pro Max) = 3.95% of the width,
 * that is 52 px out of 1320.
 */
export const STORE_GAP = 52;

/**
 * Changes the gap between the crops while keeping each element still relative to its
 * own crop (the one that contains its center): what was centered stays centered.
 */
export function setCropGap(p: Project, gap: number): void {
  const delta = gap - p.cropGap;
  if (delta !== 0) {
    const step = formatOf(p).width + p.cropGap;
    const last = Math.max(0, p.frames.length - 1);
    for (const el of p.elements) {
      const owner = Math.min(last, Math.max(0, Math.floor((el.x + el.w / 2) / step)));
      el.x += owner * delta;
    }
  }
  p.cropGap = gap;
}

export function frameX(p: Project, index: number): number {
  return index * (formatOf(p).width + p.cropGap);
}

/** A single solid color that stands for a fill: the color, or the first stop of the gradient, without transparency. */
export function fillTint(fill: Fill): string {
  const color = fill.type === 'solid' ? fill.color : [...fill.stops].sort((a, b) => a.pos - b.pos)[0]?.color ?? '#888888';
  return /^#[0-9a-f]{6}/i.test(color) ? color.slice(0, 7) : '#888888';
}

export function canvasSize(p: Project): { width: number; height: number } {
  const f = formatOf(p);
  const n = Math.max(1, p.frames.length);
  return { width: n * f.width + (n - 1) * p.cropGap, height: f.height };
}

/** The text has a style for the words between asterisks. */
export function hasAccent(el: Pick<TextElement, 'accentColor' | 'accentBackground' | 'accentItalic'>): boolean {
  return !!(el.accentColor || el.accentBackground || el.accentItalic);
}

/** With an accent style, the words between *asterisks* take it and the asterisks disappear. */
export function accentParts(text: string, accent?: string | boolean): { text: string; accent: boolean }[] {
  if (!accent) return [{ text, accent: false }];
  const out: { text: string; accent: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(/\*([^*\n]+)\*/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), accent: false });
    out.push({ text: m[1], accent: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), accent: false });
  return out;
}

export function fillCss(fill: Fill): string {
  if (fill.type === 'solid') return fill.color;
  const stops = [...fill.stops].sort((a, b) => a.pos - b.pos).map((s) => `${s.color} ${s.pos}%`);
  if (fill.type === 'radial') return `radial-gradient(ellipse closest-side at 50% 50%, ${stops.join(', ')})`;
  return `linear-gradient(${fill.angle}deg, ${stops.join(', ')})`;
}

/** Height/width ratio of the phone frame, screen included. */
export function deviceAspect(p: Project, bezel: Bezel, kind: DeviceKind = 'phone', watchModel: WatchModel = 'ultra', band = 'sport'): number {
  if (kind === 'watch') {
    const spec = WATCH_MODELS[watchModel];
    if (bezel === 'none') return spec.screen.height / spec.screen.width;
    const view = watchView(watchModel, band);
    return view.h / view.w;
  }
  const f = formatOf(p);
  if (bezel === 'none') return f.height / f.width;
  const b = DEVICE_BEZEL_RATIO;
  return (f.height / f.width + 2 * b) / (1 + 2 * b) ;
}

export type WatchModel = 'series' | 'se' | 'ultra';

interface WatchSpec {
  label: string;
  /** Pixels of the expected capture. */
  screen: { width: number; height: number };
  /** Box of the drawing, band included. */
  view: { w: number; h: number };
  caseRect: { x: number; y: number; w: number; h: number; r: number };
  /** Distance between the edge of the case and the black glass. */
  glassInset: number;
  screenRect: { x: number; y: number; w: number; h: number; r: number };
}

/**
 * Screen in the exact proportions of the capture. The case is built around it with
 * an equal black border on all four sides and concentric corners: that is why it is
 * slightly slimmer than Apple's measurements (46×39, 44×38, 49×44 mm), which would
 * leave the sides thicker than the top and bottom.
 */
export const WATCH_MODELS: Record<WatchModel, WatchSpec> = {
  series: {
    label: 'Apple Watch Series',
    screen: { width: 416, height: 496 },
    view: { w: 300, h: 520 },
    caseRect: { x: 26, y: 113.6, w: 252, h: 292.8, r: 78 },
    glassInset: 5.5,
    screenRect: { x: 46, y: 133.6, w: 212, h: 252.8, r: 58 },
  },
  se: {
    label: 'Apple Watch SE',
    screen: { width: 368, height: 448 },
    view: { w: 300, h: 520 },
    caseRect: { x: 32.5, y: 120.7, w: 239, h: 278.6, r: 64 },
    glassInset: 7,
    screenRect: { x: 61, y: 149.2, w: 182, h: 221.6, r: 35.5 },
  },
  ultra: {
    label: 'Apple Watch Ultra',
    screen: { width: 422, height: 514 },
    view: { w: 320, h: 520 },
    caseRect: { x: 28, y: 110.4, w: 256, h: 299.2, r: 62 },
    glassInset: 13,
    screenRect: { x: 57, y: 139.4, w: 198, h: 241.2, r: 33 },
  },
};

export const WATCH_FINISHES: Record<WatchModel, { id: string; label: string }[]> = {
  series: [
    { id: 'jet-black', label: 'Jet Black' },
    { id: 'silver', label: 'Silver' },
    { id: 'rose-gold', label: 'Rose Gold' },
    { id: 'space-gray', label: 'Space Gray' },
    { id: 'titanium-natural', label: 'Natural Titanium' },
    { id: 'titanium-gold', label: 'Gold Titanium' },
    { id: 'titanium-slate', label: 'Slate Titanium' },
  ],
  se: [
    { id: 'midnight', label: 'Midnight' },
    { id: 'starlight', label: 'Starlight' },
    { id: 'silver', label: 'Silver' },
  ],
  ultra: [
    { id: 'natural', label: 'Natural Titanium' },
    { id: 'black', label: 'Black Titanium' },
  ],
};

export const WATCH_BANDS: { id: string; label: string }[] = [
  { id: 'sport', label: 'Sport' },
  { id: 'sport-loop', label: 'Sport Loop' },
  { id: 'braided', label: 'Braided Solo Loop' },
  { id: 'milanese', label: 'Milanese Loop' },
  { id: 'alpine', label: 'Alpine Loop' },
  { id: 'trail', label: 'Trail Loop' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'none', label: 'No band' },
];

type WatchFields = { watchModel?: WatchModel; watchFinish?: string; band?: string; bezel?: Bezel };

export function watchModelOf(el: WatchFields): WatchModel {
  return el.watchModel === 'series' || el.watchModel === 'se' ? el.watchModel : 'ultra';
}

/** Actual finish: the chosen one, otherwise derived from the old "frame" field. */
export function watchFinishOf(el: WatchFields): string {
  const model = watchModelOf(el);
  const list = WATCH_FINISHES[model];
  if (el.watchFinish && list.some((f) => f.id === el.watchFinish)) return el.watchFinish;
  const dark = el.bezel === 'black', gold = el.bezel === 'gold';
  if (model === 'ultra') return dark ? 'black' : 'natural';
  if (model === 'se') return dark ? 'midnight' : gold ? 'starlight' : 'silver';
  return dark ? 'jet-black' : gold ? 'rose-gold' : 'silver';
}

export function watchBandOf(el: WatchFields): string {
  if (el.band && WATCH_BANDS.some((b) => b.id === el.band)) return el.band;
  return watchModelOf(el) === 'ultra' ? 'alpine' : 'sport';
}

/** Part of the drawing taken by the element: without the band only the case is left. */
export function watchView(model: WatchModel, band: string): { x: number; y: number; w: number; h: number } {
  const spec = WATCH_MODELS[model];
  if (band !== 'none') return { x: 0, y: 0, w: spec.view.w, h: spec.view.h };
  const m = 12;
  return { x: 0, y: spec.caseRect.y - m, w: spec.view.w, h: spec.caseRect.h + 2 * m };
}

/** Band color when it is not chosen by hand. */
export function watchBandColor(model: WatchModel, finish: string, band: string): string {
  if (band === 'milanese') return /black|midnight|slate|gray/.test(finish) ? '#3a3a3e' : /gold|starlight/.test(finish) ? '#d9c3a5' : '#c9ccd1';
  if (model === 'ultra') return finish === 'black' ? '#232327' : band === 'ocean' ? '#f2f1ec' : band === 'trail' ? '#4f6b8f' : '#e6dfd0';
  if (/black|midnight|slate|gray/.test(finish)) return '#1d1d20';
  if (/rose/.test(finish)) return '#ecd3c8';
  if (/gold|starlight/.test(finish)) return '#e8dcc8';
  return '#dfe3e8';
}

/** Frame thickness relative to the screen width. */
export const DEVICE_BEZEL_RATIO = 0.038;

export const KNOWN_LOCALES: { code: string; name: string; flag: string }[] = [
  { code: 'en-US', name: 'American English', flag: '🇺🇸' },
  { code: 'en-GB', name: 'British English', flag: '🇬🇧' },
  { code: 'it', name: 'Italian', flag: '🇮🇹' },
  { code: 'fr-FR', name: 'French', flag: '🇫🇷' },
  { code: 'de-DE', name: 'German', flag: '🇩🇪' },
  { code: 'es-ES', name: 'European Spanish', flag: '🇪🇸' },
  { code: 'es-MX', name: 'Mexican Spanish', flag: '🇲🇽' },
  { code: 'pt-BR', name: 'Brazilian Portuguese', flag: '🇧🇷' },
  { code: 'pt-PT', name: 'European Portuguese', flag: '🇵🇹' },
  { code: 'nl-NL', name: 'Dutch', flag: '🇳🇱' },
  { code: 'sv', name: 'Swedish', flag: '🇸🇪' },
  { code: 'da', name: 'Danish', flag: '🇩🇰' },
  { code: 'no', name: 'Norwegian', flag: '🇳🇴' },
  { code: 'fi', name: 'Finnish', flag: '🇫🇮' },
  { code: 'pl', name: 'Polish', flag: '🇵🇱' },
  { code: 'tr', name: 'Turkish', flag: '🇹🇷' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺' },
  { code: 'uk', name: 'Ukrainian', flag: '🇺🇦' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷' },
  { code: 'zh-Hans', name: 'Simplified Chinese', flag: '🇨🇳' },
  { code: 'zh-Hant', name: 'Traditional Chinese', flag: '🇹🇼' },
  { code: 'ar-SA', name: 'Arabic', flag: '🇸🇦' },
  { code: 'hi', name: 'Hindi', flag: '🇮🇳' },
  { code: 'id', name: 'Indonesian', flag: '🇮🇩' },
  { code: 'th', name: 'Thai', flag: '🇹🇭' },
  { code: 'vi', name: 'Vietnamese', flag: '🇻🇳' },
];

const displayNames = new Map<Lang, Intl.DisplayNames>();

/** Name of a language in the interface language: the known ones are in the dictionaries, the others come from the system. */
export function localeInfo(code: string, lang: Lang = getLang()): { code: string; name: string; flag: string } {
  const known = KNOWN_LOCALES.find((l) => l.code === code);
  if (known) return { ...known, name: t(known.name, undefined, lang) };
  let names = displayNames.get(lang);
  if (!names) {
    names = new Intl.DisplayNames([lang], { type: 'language', languageDisplay: 'dialect', fallback: 'none' });
    displayNames.set(lang, names);
  }
  let name: string | undefined;
  try {
    name = names.of(code);
  } catch {
    name = undefined;
  }
  return { code, name: name ? name.charAt(0).toLocaleUpperCase(lang) + name.slice(1) : code, flag: '🌐' };
}

export function isValidLocale(code: string): boolean {
  return /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(code);
}

export function isValidSceneName(name: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{0,63}$/.test(name);
}

export const SYSTEM_FONTS: { label: string; family: string }[] = [
  { label: 'SF Pro (system)', family: 'system-ui, -apple-system, "Helvetica Neue", sans-serif' },
  { label: 'Helvetica Neue', family: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  { label: 'Avenir Next', family: '"Avenir Next", Avenir, sans-serif' },
  { label: 'Avenir Next Condensed', family: '"Avenir Next Condensed", "Arial Narrow", sans-serif' },
  { label: 'Arial Black', family: '"Arial Black", "Helvetica Neue", sans-serif' },
  { label: 'Arial Rounded', family: '"Arial Rounded MT Bold", "Helvetica Neue", sans-serif' },
  { label: 'Futura', family: 'Futura, "Trebuchet MS", sans-serif' },
  { label: 'Gill Sans', family: '"Gill Sans", sans-serif' },
  { label: 'Optima', family: 'Optima, sans-serif' },
  { label: 'Georgia', family: 'Georgia, serif' },
  { label: 'New York / Charter', family: 'Charter, "Iowan Old Style", Georgia, serif' },
  { label: 'Didot', family: 'Didot, "Bodoni 72", serif' },
  { label: 'Baskerville', family: 'Baskerville, Georgia, serif' },
  { label: 'Hoefler Text', family: '"Hoefler Text", "Iowan Old Style", Georgia, serif' },
  { label: 'Iowan Old Style', family: '"Iowan Old Style", Georgia, serif' },
  { label: 'Big Caslon', family: '"Big Caslon", Baskerville, Georgia, serif' },
  { label: 'Rockwell', family: 'Rockwell, "American Typewriter", serif' },
  { label: 'American Typewriter', family: '"American Typewriter", serif' },
  { label: 'Menlo', family: 'Menlo, Monaco, monospace' },
];

export function newId(prefix: string): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${r}`;
}
