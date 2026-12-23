// Starting templates for a new project. They use only texts, devices, pieces of the
// captures, graphics and shapes: no external files, so they work with any format.

import { DICTIONARY, Lang, t } from './i18n.ts';
import { Fill, FORMATS, Project, STORE_GAP, regionOf, setCropGap } from './model.ts';
import { CLAIMS, GALLERY, galleryBuilders } from './template-gallery.ts';
import { AVENIR, Build, MONO, builder, fitSpans, frames, merge, numbered } from './template-kit.ts';

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
}

export const TEMPLATES: TemplateInfo[] = [
  ...GALLERY,
  { id: 'perspective', name: '3D Perspective', description: 'Peach and coral, phones tilted in 3D: three-quarter view, lying across two images, two facing each other' },
];

/** Template used when none is given. */
export const DEFAULT_TEMPLATE = TEMPLATES[0].id;

export const BLANK_TEMPLATE: TemplateInfo = { id: 'blank', name: 'Blank', description: 'Three empty images: start from scratch' };

const builders: Record<string, Build> = {
  ...galleryBuilders,
  blank(project) {
    project.frames = frames(['Image 1', 'Image 2', 'Image 3']);
    project.background = { type: 'solid', color: '#f2f2f7' };
    project.scenes = [];
    return { en: {}, it: {} };
  },

  perspective(project) {
    const b = builder(project);
    project.frames = frames(['Opener', 'On the table', 'Close up', 'Together']);
    project.background = { type: 'linear', angle: 160, stops: [{ color: '#fff3e6', pos: 0 }, { color: '#ffd9c0', pos: 55 }, { color: '#f6b59b', pos: 100 }] };
    const ink = '#2b1710', coral = '#d8452e';
    const tag = { color: coral, fontFamily: MONO, fontWeight: 700, letterSpacing: 0 };
    const title = { color: ink, fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2.5 };
    // Soft lights behind the devices: they separate the body from the background.
    // Glows: from solid white to transparent, without an edge.
    const glow: Fill = { type: 'radial', stops: [{ color: '#ffffff', pos: 0 }, { color: '#ffffff00', pos: 100 }] };
    b.shape('glow_1', 'Glow 1', { xW: -0.1, yH: 0.3, wW: 1.2, hW: 1.2, ellipse: true, fill: glow, opacity: 0.6 });
    b.shape('glow_2', 'Glow 2', { xW: 1.25, yH: 0.3, wW: 1.5, hW: 1.5, ellipse: true, fill: glow, opacity: 0.5 });
    b.shape('glow_4', 'Glow 4', { xW: 2.95, yH: 0.3, wW: 1.1, hW: 1.1, ellipse: true, fill: glow, opacity: 0.6 });
    // Image 1: three-quarter phone, the left side is visible.
    b.phone('phone_1', 'Three-quarter phone', 'list', { centerW: 0.52, yH: 0.3, wW: 0.76, tiltX: 6, tiltY: 26 });
    // Images 2 and 3: phone lying across the two.
    b.phone('phone_2', 'Lying phone', 'detail', { centerW: 1.98, yH: 0.275, wW: 1.1, tiltX: 30, tiltY: -22, rotation: 8 });
    // Image 4: two phones facing each other, the second one further forward.
    b.phone('phone_3', 'Back phone', 'list', { centerW: 3.3, yH: 0.27, wW: 0.56, tiltX: 4, tiltY: 28 });
    b.phone('phone_4', 'Front phone', 'detail', { centerW: 3.7, yH: 0.4, wW: 0.6, tiltX: 4, tiltY: -28 });
    for (let i = 0; i < 4; i++) {
      b.text(`tag_${i + 1}`, `Label ${i + 1}`, i, { ...tag, yH: 0.05, hH: 0.025, sizeW: 0.034 });
      b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { ...title, yH: 0.08, hH: 0.15, sizeW: 0.1 });
    }
    project.elements = b.elements;
    return merge(
      numbered('tag', ['New look', 'Always at hand', 'Every detail', 'Better together'], ['Nuovo look', 'Sempre a portata', 'Ogni dettaglio', 'Meglio insieme']),
      numbered('title', ['See it from\na new angle', 'Right where\nyou need it', 'Closer to\nwhat matters', 'List and detail,\nside by side'], ['Guardalo da\nun’altra parte', 'Proprio dove\nti serve', 'Più vicino a\nciò che conta', 'Lista e dettaglio,\nfianco a fianco']),
    );
  },
};

/** A template saved by the user is referred to as `project:<id>`. */
export const USER_TEMPLATE_PREFIX = 'project:';

/** Copy of a project to keep as a template: same composition, no captures. */
export function templateFromProject(source: Project, id: string, name: string): Project {
  const p = structuredClone(source);
  p.id = id;
  p.name = name;
  p.revision = 0;
  p.template = true;
  p.captures = Object.fromEntries(p.locales.map((l) => [l, {}]));
  return p;
}

/**
 * New project from a saved template. The format stays the template's (positions are
 * in pixels); the texts of each language come from the same language in the
 * template, then from the same language of another country, then from the template's
 * source language.
 */
export function projectFromTemplate(template: Project, id: string, name: string, options: { sourceLocale?: string; locales?: string[] } = {}): Project {
  const p = structuredClone(template);
  delete p.template;
  p.id = id;
  p.name = name;
  p.revision = 0;
  p.sourceLocale = options.sourceLocale ?? template.sourceLocale;
  p.locales = Array.from(new Set([p.sourceLocale, ...(options.locales ?? [])]));
  const textIds = p.elements.filter((e) => e.type === 'text').map((e) => e.id);
  const from = (loc: string): Record<string, string> => {
    const sameLanguage = template.locales.find((l) => l.split('-')[0] === loc.split('-')[0]);
    return template.texts[loc] ?? (sameLanguage ? template.texts[sameLanguage] : undefined) ?? template.texts[template.sourceLocale] ?? {};
  };
  p.texts = Object.fromEntries(p.locales.map((l) => [l, Object.fromEntries(textIds.map((t) => [t, from(l)[t] ?? '']))]));
  p.captures = Object.fromEntries(p.locales.map((l) => [l, {}]));
  return p;
}

/** Icons, step numbers and short words ("1", ":pin:", "FOR") work in any app: they are not sample texts. */
function isSampleCopy(text: string): boolean {
  return (text.replace(/:[a-z0-9-]+:/g, '').match(/\p{L}/gu)?.length ?? 0) > 3;
}

/** Ids used before the templates had English names: old projects and scripts may still carry them. */
const FORMER_IDS: Record<string, string> = {
  notturno: 'nocturne', laguna: 'lagoon', rubino: 'ruby', pomodoro: 'tomato', carta: 'paper', bosco: 'forest', nuvola: 'cloud',
  ghiaccio: 'ice', brace: 'ember', velluto: 'velvet', girasole: 'sunflower', prospettiva: 'perspective', vuoto: 'blank',
};

/** The current id of a built-in template, also from its former one; undefined if there is no such template. */
export function templateId(id: string): string | undefined {
  const current = Object.hasOwn(FORMER_IDS, id) ? FORMER_IDS[id] : id;
  return Object.hasOwn(builders, current) ? current : undefined;
}

export function isTemplate(id: string): boolean {
  return templateId(id) !== undefined;
}

/**
 * Name of an image or element of a built-in template in the given language. A
 * trailing number stays: "Tile 3" → "Tessera 3". Without a translation the name
 * stays the English one.
 */
export function templateName(name: string, lang: Lang): string {
  if (lang === 'en') return name;
  const [, base, num] = /^(.*?)(?: (\d+))?$/.exec(name)!;
  const key = DICTIONARY[`${base}@@name`] ? `${base}@@name` : DICTIONARY[base] ? base : undefined;
  if (!key) return name;
  return num ? `${t(key, undefined, lang)} ${num}` : t(key, undefined, lang);
}

export function createProject(
  id: string,
  name: string,
  options: { format?: string; sourceLocale?: string; locales?: string[]; template?: string; lang?: Lang } = {},
): Project {
  const template = (options.template && templateId(options.template)) || DEFAULT_TEMPLATE;
  return createProjectWith(id, name, builders[template], { ...options, starter: template === BLANK_TEMPLATE.id ? undefined : template });
}

/** Like createProject, with a given composition (the tests use a fixed test project). */
export function createProjectWith(
  id: string,
  name: string,
  build: Build,
  options: { format?: string; sourceLocale?: string; locales?: string[]; lang?: Lang; starter?: string } = {},
): Project {
  const format = options.format && FORMATS[options.format] ? options.format : 'iphone-6.9';
  const sourceLocale = options.sourceLocale ?? 'en-US';
  const locales = Array.from(new Set([sourceLocale, ...(options.locales ?? [])]));
  const project: Project = {
    schema: 1, id, name, revision: 0, format, frames: [], cropGap: 0, sourceLocale, locales,
    scenes: ['list', 'detail'], background: { type: 'solid', color: '#222222' }, elements: [], texts: {}, captures: {}, fonts: [],
  };
  const copy = build(project);
  const textIds = project.elements.filter((e) => e.type === 'text').map((e) => e.id);
  const sourceCopy = copy[sourceLocale.split('-')[0]] ?? copy.en;
  // Each box must hold the lines of the longest text among the known languages:
  // if it is too short it grows around its own center.
  for (const el of project.elements) {
    // Same shape that the editor operations produce.
    el.rotation = ((el.rotation % 360) + 360) % 360;
    if (el.type !== 'text') continue;
    const lines = Math.max(1, ...Object.values(copy).map((c) => (c[el.id] ?? '').split('\n').length));
    const needed = Math.ceil(lines * el.fontSize * el.lineHeight) + 6;
    if (needed > el.h) {
      if (el.valign === 'middle') el.y -= Math.round((needed - el.h) / 2);
      el.h = needed;
    }
  }
  for (const loc of locales) {
    const localized = copy[loc.split('-')[0]] ?? sourceCopy;
    project.texts[loc] = Object.fromEntries(textIds.map((t) => [t, localized[t] ?? sourceCopy[t] ?? '']));
    project.captures[loc] = {};
  }
  // The templates are drawn with the crops side by side: the store gap is applied at
  // the end, moving each element together with its own crop.
  setCropGap(project, STORE_GAP);
  fitSpans(project);
  if (options.starter) {
    const claimIds = new Set(CLAIMS[options.starter] ?? []);
    const all = Object.values(copy).flatMap((c) => Object.entries(c));
    project.starter = {
      template: options.starter,
      claims: [...new Set(all.filter(([k]) => claimIds.has(k)).map(([, v]) => v))],
      copy: [...new Set(all.filter(([k, v]) => !claimIds.has(k) && isSampleCopy(v)).map(([, v]) => v))],
      regions: Object.fromEntries(project.elements.flatMap((el) => ((el.type === 'cutout' && !el.anchor) || el.type === 'lens' ? [[el.id, regionOf(el)]] : []))),
    };
  }
  // Image and layer names in the language of whoever creates the project from the editor;
  // English for everyone else.
  if (options.lang && options.lang !== 'en') {
    for (const f of project.frames) f.name = templateName(f.name, options.lang);
    for (const el of project.elements) el.name = templateName(el.name, options.lang);
  }
  return project;
}
