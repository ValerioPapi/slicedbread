// MCP server (stdio). It never touches the project files: it forwards every operation
// to the local service, the same one the editor uses, so the agent's changes
// show up in the browser right away.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, openSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { captureMatrix } from '../shared/captures.ts';
import type { Issue } from '../shared/checks.ts';
import { liftCutout, parseAnchors } from '../shared/cutout.ts';
import { t } from '../shared/i18n.ts';
import { FORMATS, type DeviceElement, type Project } from '../shared/model.ts';
import { routeOps } from '../shared/resolve.ts';
import { agentError } from './errors.ts';
import { TEMPLATES, USER_TEMPLATE_PREFIX, createProject } from '../shared/template.ts';

const STUDIO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.STUDIO_PORT ?? 4517);
const BASE = `http://127.0.0.1:${PORT}`;

async function healthy(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok && ((await res.json()) as { name?: string }).name === 'slicedbread';
  } catch {
    return false;
  }
}

let starting: Promise<void> | null = null;

/** Starts the service if it is not already listening (for example opened by `npm start`). */
function ensureService(): Promise<void> {
  starting ??= (async () => {
    if (await healthy()) return;
    if (!existsSync(path.join(STUDIO_ROOT, 'dist', 'index.html'))) {
      const build = spawnSync('npm', ['run', 'build'], { cwd: STUDIO_ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
      if (build.status !== 0) throw new Error(`Could not build the editor. Run: npm --prefix ${STUDIO_ROOT} install && npm --prefix ${STUDIO_ROOT} run build`);
    }
    const log = openSync(path.join(os.tmpdir(), 'slicedbread.log'), 'a');
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: STUDIO_ROOT, detached: true, stdio: ['ignore', log, log] });
    child.unref();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (await healthy()) return;
    }
    throw new Error(`The local service does not answer on ${BASE}. Log: ${path.join(os.tmpdir(), 'slicedbread.log')}`);
  })().finally(() => {
    starting = null;
  });
  return starting;
}

class ServiceError extends Error {
  constructor(public status: number, message: string, public body: Record<string, unknown>) {
    super(message);
  }
}

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown, raw?: Buffer): Promise<T> {
  await ensureService();
  const headers: Record<string, string> = { 'x-studio-client': 'mcp' };
  if (raw) headers['content-type'] = 'application/octet-stream';
  else if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(BASE + url, { method, headers, body: raw ? new Uint8Array(raw) : body !== undefined ? JSON.stringify(body) : undefined });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ServiceError(res.status, String(data.error ?? `Error ${res.status}`), data);
  return data as T;
}

interface ProjectLike {
  id: string; name: string; revision: number; format: string; cropGap: number; sourceLocale: string; locales: string[]; scenes: string[];
  frames: { id: string; name: string }[];
  elements: Record<string, unknown>[];
  texts: Record<string, Record<string, string>>;
  captures: Record<string, Record<string, { file: string; width: number; height: number; anchors?: Record<string, unknown> }>>;
  background: unknown;
  backgroundImage?: unknown;
  localeLayout?: unknown;
  acceptedIssues?: string[];
}

/** Compact view for the agent: same content as project.json, plus the useful references. */
function describe(p: ProjectLike): Record<string, unknown> {
  const captures: Record<string, Record<string, string>> = {};
  const anchors: Record<string, Record<string, string[]>> = {};
  for (const locale of p.locales) {
    captures[locale] = {};
    for (const scene of p.scenes) {
      const c = p.captures[locale]?.[scene];
      captures[locale][scene] = c ? `${c.width}x${c.height}` : 'MISSING';
      const names = Object.keys(c?.anchors ?? {});
      if (names.length) (anchors[scene] ??= {})[locale] = names.sort();
    }
  }
  return {
    id: p.id, name: p.name, revision: p.revision, editorUrl: `${BASE}/?p=${p.id}`,
    format: p.format, cropGap: p.cropGap, sourceLocale: p.sourceLocale, locales: p.locales, scenes: p.scenes,
    frames: p.frames.map((f, i) => ({ index: i, ...f })),
    starterTemplate: (p as unknown as Project).starter?.template ?? null,
    background: p.background,
    backgroundImage: p.backgroundImage ?? null,
    elements: p.elements,
    texts: p.texts,
    localeLayout: p.localeLayout ?? {},
    acceptedIssues: p.acceptedIssues ?? [],
    captures,
    anchors,
    captureTable: captureMatrix(p as unknown as Project, 'en').map((r) => ({
      capture: r.scene, usedBy: r.usedBy, byLocale: Object.fromEntries(r.cells.map((c) => [c.locale, c.status === 'ok' ? 'ok' : `${c.status}: ${c.problems.join(' ') || c.label}`])),
    })),
    note: 'A capture (field "scene") is one app screen and has one PNG per language: captureTable shows its status per language (ok, warning, error, missing = needed and absent, empty = absent but unused). Layout (frames, elements) is shared by all languages; texts and captures are per language. Coordinates are pixels of one continuous canvas: image N starts at x = N × (format width + cropGap). background is the base color; backgroundImage (or null) sits above it and below every element: it is not an element, set it with set_background_image. anchors[scene][locale] lists named boxes of app elements inside that capture: a cutout with an anchor follows them in every language. localeLayout[locale][id] holds single-language tweaks (dx, dy offsets; w, h, rotation, fontSize, hidden values). starterTemplate is the ready-made template the project came from. Read get_design_guide before working.',
  };
}

/** Warnings carry their phrase and values for the editor: agents only need the message. */
function plainIssues(report: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(report.issues)) return report;
  return { ...report, issues: (report.issues as Issue[]).map(({ text: _text, params: _params, ...i }) => i) };
}

function exportMessage(r: Record<string, unknown>): Record<string, unknown> {
  const files = (r.files as unknown[] | undefined)?.length ?? 0;
  const message = r.exported
    ? `${r.draft ? 'Draft' : 'Final export'}: ${files} PNGs.${r.draft && r.errors ? ` ${r.errors} issue(s) still block the final export.` : ''}`
    : `Final export blocked: ${r.errors} issue(s) to solve.`;
  return { ...r, message };
}

function ok(value: unknown) {
  return { content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] };
}

function failure(e: unknown) {
  const err = e as ServiceError;
  let text = agentError(err.message ?? String(e));
  if (err.status === 409) text += ' Call get_project for the current state.';
  return { isError: true, content: [{ type: 'text' as const, text }] };
}

type Result = ReturnType<typeof ok> | ReturnType<typeof failure> | { content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] };
function guard<A>(fn: (args: A) => Promise<Result>): (args: A) => Promise<Result> {
  return async (args) => {
    try {
      return await fn(args);
    } catch (e) {
      return failure(e);
    }
  };
}

const server = new McpServer(
  { name: 'slicedbread', version: '0.3.0' },
  {
    instructions:
      'Sliced Bread Studio makes App Store screenshots. ALWAYS call get_design_guide first: it says how to start, what to ask the user, how to capture the app and how to verify. If the user already picked a template or opened a project, work on that one (list_projects); otherwise show 3 fitting templates (list_templates) and ask once. Never publish invented numbers, awards or reviews. After each change look at it (render_frame, render_locales), then check_project. Not done until you have seen every language.',
  },
);
const project = z.string().describe('Project id (from list_projects)');
const baseRevision = z.number().int().optional().describe('Revision read with get_project. If given, the change is rejected when the editor has changed the same fields in the meantime.');

async function applyOps(id: string, ops: unknown[], base?: number) {
  const r = await call<{ project: ProjectLike }>('POST', `/api/projects/${id}/ops`, { ops, baseRevision: base });
  return r.project;
}

server.registerTool(
  'get_design_guide',
  {
    description: 'How to use Sliced Bread Studio, start to finish: starting a job and what to ask, capturing the app in every language, what makes a good App Store screenshot, techniques, languages, checks, Apple rules. Read it before creating or changing a project.',
    inputSchema: {},
  },
  guard(async () => ok((await fs.readFile(path.join(STUDIO_ROOT, 'mcp', 'guide.md'), 'utf8')).replaceAll('{{STUDIO}}', STUDIO_ROOT))),
);

server.registerTool('list_projects', { description: 'Lists the screenshot projects on this Mac, most recent first. Entries with template: true are the user’s own templates.', inputSchema: {} }, guard(async () => ok(await call('GET', '/api/projects'))));

server.registerTool(
  'list_templates',
  {
    description: 'Shows the ready-made templates as a picture, with a description and what each one contains. Without ids: all of them, small. With ids: up to 4, larger, to compare or show to the user. The picture is also saved to imageFile: if the user cannot see tool images, open that file for them. The user’s own templates are listed too (look at them with render_preview).',
    inputSchema: { ids: z.array(z.string()).optional(), format: z.enum(['iphone-6.9', 'iphone-6.5', 'iphone-6.3', 'ipad-13']).optional() },
  },
  guard(async (a) => {
    await ensureService();
    const q = new URLSearchParams({ ...(a.ids?.length ? { ids: a.ids.join(',') } : {}), ...(a.format ? { format: a.format } : {}) });
    const picture = await image(`/api/templates.png?${q}`);
    const png = (picture as { content: { data?: string }[] }).content[0].data!;
    const imageFile = path.join(os.tmpdir(), `slicedbread-templates${a.ids?.length ? `-${a.ids.join('-')}` : ''}.png`);
    await fs.writeFile(imageFile, Buffer.from(png, 'base64'));
    const own = (await call<{ id: string; name: string; template?: boolean; format: string }[]>('GET', '/api/projects')).filter((p) => p.template);
    const templates = TEMPLATES.filter((x) => !a.ids?.length || a.ids.includes(x.id)).map((x) => {
      const p = createProject(x.id, x.id, { template: x.id, lang: 'en' });
      const pieces = p.elements.filter((e) => e.type === 'cutout' || e.type === 'lens').length;
      return { id: x.id, description: t(x.description, undefined, 'en'), images: p.frames.length, phones: p.elements.filter((e) => e.type === 'device').length, piecesToRepoint: pieces, inventedClaimsToReplace: p.starter?.claims.length ? p.elements.filter((e) => e.type === 'text' && p.starter!.claims.includes(p.texts['en-US'][e.id])).map((e) => e.id) : [] };
    });
    return { content: [...picture.content, { type: 'text' as const, text: JSON.stringify({ imageFile, templates, ownTemplates: own.map((p) => ({ template: `${USER_TEMPLATE_PREFIX}${p.id}`, name: p.name, format: p.format })) }, null, 2) }] };
  }),
);

server.registerTool(
  'create_project',
  {
    description: 'Creates a project from a template or blank. Choose the template with list_templates, with the user unless they told you to decide.',
    inputSchema: {
      name: z.string(),
      format: z.enum(['iphone-6.9', 'iphone-6.5', 'iphone-6.3', 'ipad-13']).optional(),
      template: z.string().describe(`"blank" (three empty images), or one of ${TEMPLATES.map((x) => x.id).join(', ')}, or "${USER_TEMPLATE_PREFIX}<id>" for one of the user’s own templates (its format wins).`),
      sourceLocale: z.string().optional().describe('Default: en-US'),
      locales: z.array(z.string()).optional().describe('Other languages, e.g. ["it"]'),
    },
  },
  guard(async (a) => ok(describe(await call<ProjectLike>('POST', '/api/projects', { ...a, lang: 'en' })))),
);

server.registerTool(
  'save_as_template',
  {
    description: 'Saves a project’s composition as a starting template (elements, texts, images and fonts; no captures). Reuse it with create_project and template "project:<id>".',
    inputSchema: { project, name: z.string().optional().describe('Template name; default: the project name') },
  },
  guard(async (a) => ok(await call('POST', `/api/projects/${a.project}/template`, { name: a.name }))),
);

server.registerTool(
  'get_project',
  { description: 'Reads a project: images, elements with positions, texts per language, captures present or missing, anchors, current revision.', inputSchema: { project } },
  guard(async (a) => ok(describe(await call<ProjectLike>('GET', `/api/projects/${a.project}`)))),
);

server.registerTool(
  'set_texts',
  {
    description: 'Writes one or more texts per language (translations included). The layout stays shared: if a text does not fit its box, write a shorter one and run check_project again.',
    inputSchema: {
      project,
      texts: z.array(z.object({ elementId: z.string(), locale: z.string(), text: z.string().describe('Use \\n for a line break') })).min(1),
      baseRevision,
    },
  },
  guard(async (a) => {
    const p = await applyOps(a.project, a.texts.map((t) => ({ op: 'text.set', id: t.elementId, locale: t.locale, text: t.text })), a.baseRevision);
    return ok({ revision: p.revision, texts: p.texts });
  }),
);

server.registerTool(
  'add_locale',
  { description: 'Adds a language to the project. Texts start as copies of the source language: translate them with set_texts, and assign its captures.', inputSchema: { project, locale: z.string().describe('Code, e.g. fr-FR') } },
  guard(async (a) => ok(describe(await applyOps(a.project, [{ op: 'locale.add', locale: a.locale }])))),
);

server.registerTool(
  'update_element',
  {
    description: 'Moves, resizes, rotates or restyles an element, in every language (for one language: set_layout_for_locale). Common fields: x, y, w, h, rotation, opacity, hidden, locked, name, group (same value = selected and moved together in the editor; null = none). Text: fontFamily, fontSize, fontWeight, color, align, valign, lineHeight, letterSpacing, allowSplit; words between *asterisks* in the text take accentColor (color), accentBackground (highlighter box) or accentItalic; the asterisks are not shown, null removes. italic. highlight {color,padX,padY,radius} = background behind each line, following line breaks (sticker look: add a few degrees of rotation); strokeWidth and strokeColor = letter outline; textShadow {color,blur,y}. autoFit true + minFontSize: in each language the size drops just enough to fit the box. In the text :name: inserts an icon in the text color (calendar, clock, dollar, euro, bolt, heart, star, check, camera, mic, bell, chart, lock, sparkle, globe, music, leaf, sun, moon, pin, chat, user, shield, play, trophy, flame, book, gift, search, arrow-right); emoji are typed directly. Device: device (phone|watch), scene, bezel (black|silver|gold|none), shadow; for a watch also watchModel (series|se|ultra), watchFinish (series: jet-black|silver|rose-gold|space-gray|titanium-natural|titanium-gold|titanium-slate; se: midnight|starlight|silver; ultra: natural|black), band (sport|sport-loop|braided|milanese|alpine|trail|ocean|none) and bandColor; height follows width. 3D tilt of a device: tiltY (degrees, -60 to 60; positive = screen faces right, left side visible) and tiltX (positive = screen faces up); 0 or null = straight on. Typical: tiltY ±20…30 with tiltX 5…10. Graphic: graphic (laurel-wreath|laurel-branch|stars|star|shield-check|check-circle|sparkle|arrow|medal|heart), color, flipX. Image: fit, radius, flipX, dropShadow ({color,blur,y}: follows the outline of a transparent PNG). Cutout (piece of a capture): scene, anchor (the piece follows that app element in every language) or sx, sy, sw, sh (fixed box, fractions 0..1 of the capture), pad, radius, ellipse, strokeWidth, strokeColor, dropShadow, tiltX, tiltY, allowSplit; height follows the piece. Shape: shape (rect|ellipse|pill|triangle|polygon|star|seal|ring|arc|arrow|wave|blob|bubble; null = rect), fill ({type:solid,color} | {type:linear,angle,stops:[{color,pos}]} | {type:radial,stops}; colors accept #rrggbbaa: a radial from solid to transparent is a glow), radius, points (sides, tips, teeth, waves or lobes), amount (0-100: tip depth, ring/arc/arrow thickness, wave height, irregularity, bubble tail), sweep (arc degrees), blur (px), strokeWidth and strokeColor (inner outline), dropShadow ({color,blur,y} or null). Lens (magnified detail of a capture): scene, focusX and focusY (0-1, capture point at the center), zoom (1-12), ellipse (true = round), radius, strokeWidth, strokeColor, shadow.',
    inputSchema: { project, elementId: z.string(), patch: z.record(z.string(), z.unknown()), baseRevision },
  },
  guard(async (a) => {
    const p = await applyOps(a.project, [{ op: 'element.update', id: a.elementId, patch: a.patch }], a.baseRevision);
    return ok({ revision: p.revision, element: p.elements.find((e) => e.id === a.elementId) });
  }),
);

server.registerTool(
  'set_layout_for_locale',
  {
    description: 'Adjusts position and size of an element in one language only, when its translation or capture needs it (longer title, taller card). Other languages do not change. Values as seen in that language: x, y, w, h, rotation, fontSize, hidden. clear=true removes the element’s tweaks in that language. Not for the source language: there, change the shared layout with update_element.',
    inputSchema: {
      project,
      elementId: z.string(),
      locale: z.string(),
      x: z.number().optional(), y: z.number().optional(), w: z.number().positive().optional(), h: z.number().positive().optional(),
      rotation: z.number().optional(), fontSize: z.number().positive().optional(), hidden: z.boolean().optional(),
      clear: z.boolean().optional(),
      baseRevision,
    },
  },
  guard(async (a) => {
    if (a.clear) {
      const p = await applyOps(a.project, [{ op: 'layout.clear', id: a.elementId, locale: a.locale }], a.baseRevision);
      return ok({ revision: p.revision, localeLayout: (p.localeLayout as Record<string, unknown> | undefined) ?? {} });
    }
    const current = await call<Project>('GET', `/api/projects/${a.project}`);
    if (a.locale === current.sourceLocale) throw new ServiceError(422, `${a.locale} is the source language: use update_element for the shared layout.`, {});
    const patch: Record<string, unknown> = {};
    for (const k of ['x', 'y', 'w', 'h', 'rotation', 'fontSize', 'hidden'] as const) if (a[k] !== undefined) patch[k] = a[k];
    if (Object.keys(patch).length === 0) throw new ServiceError(422, 'Give at least one of x, y, w, h, rotation, fontSize, hidden, or clear.', {});
    const ops = routeOps(current, a.locale, true, [{ op: 'element.update', id: a.elementId, patch }]);
    const p = await applyOps(a.project, ops, a.baseRevision ?? current.revision);
    return ok({ revision: p.revision, localeLayout: (p.localeLayout as Record<string, Record<string, unknown>> | undefined)?.[a.locale]?.[a.elementId] ?? null });
  }),
);

server.registerTool(
  'set_capture_anchors',
  {
    description: 'Marks named boxes of app elements (cards, buttons, rows) inside a capture. Cutouts (type cutout, field anchor) use them to follow the element in every language. They usually come with the capture: import_captures_folder reads <locale>/<scene>.json next to the PNG. By hand: look at the capture, then give the boxes. With space={width,height} the numbers are points or pixels of that space (e.g. the screen in points); without it, fractions 0..1 of the capture.',
    inputSchema: {
      project,
      scene: z.string(),
      locale: z.string(),
      anchors: z.record(z.string(), z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).nullable()).describe('name → {x,y,w,h}; null removes that anchor'),
      space: z.object({ width: z.number().positive(), height: z.number().positive() }).optional(),
      merge: z.boolean().optional().describe('true (default) adds to the existing anchors; false replaces them'),
      baseRevision,
    },
  },
  guard(async (a) => {
    const removed = Object.entries(a.anchors).filter(([, v]) => v === null).map(([k]) => k);
    const parsed = parseAnchors({ anchors: Object.fromEntries(Object.entries(a.anchors).filter(([, v]) => v !== null)), space: a.space });
    const list: Record<string, unknown> = { ...parsed.anchors, ...Object.fromEntries(removed.map((k) => [k, null])) };
    const p = await applyOps(a.project, [{ op: 'capture.anchors', locale: a.locale, scene: a.scene, anchors: list, merge: a.merge !== false }], a.baseRevision);
    return ok({ revision: p.revision, anchors: p.captures[a.locale]?.[a.scene]?.anchors ?? {}, ...(parsed.skipped.length ? { skipped: parsed.skipped, note: 'Invalid names or boxes (names: letters, digits, . _ - :; boxes inside the capture).' } : {}) });
  }),
);

server.registerTool(
  'lift_from_device',
  {
    description: 'Lifts a piece of the capture shown by a phone (card, button, row) and puts it on top, at the same spot of the screen, larger and with a shadow: the card popping out of the phone. The tool computes projection and size, even for a rotated or 3D-tilted phone. The piece is an element of type "cutout": move, rotate or tilt it later with update_element. With anchor it follows the app element in every language; with rect (fractions 0..1 of the capture) it is a fixed box.',
    inputSchema: {
      project,
      deviceId: z.string().describe('Id of the phone (element of type device)'),
      anchor: z.string().optional().describe('Anchor name (see anchors in get_project)'),
      rect: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional().describe('Box in fractions 0..1 of the capture, when there is no anchor'),
      pad: z.number().min(0).max(0.2).optional().describe('Margin around the anchor, fraction of the capture width'),
      scale: z.number().min(0.5).max(3).optional().describe('Size relative to the piece on screen; default 1.12'),
      dx: z.number().optional().describe('Horizontal offset in canvas pixels'),
      dy: z.number().optional(),
      rotate: z.number().min(-45).max(45).optional().describe('Degrees added to the phone rotation'),
      tiltX: z.number().min(-60).max(60).optional(), tiltY: z.number().min(-60).max(60).optional(),
      name: z.string().optional(),
      baseRevision,
    },
  },
  guard(async (a) => {
    const current = await call<Project>('GET', `/api/projects/${a.project}`);
    const device = current.elements.find((e) => e.id === a.deviceId);
    if (!device || device.type !== 'device') throw new ServiceError(404, `No device with id ${a.deviceId}`, {});
    const el = liftCutout(current, device as DeviceElement, { anchor: a.anchor, rect: a.rect, pad: a.pad }, { scale: a.scale, dx: a.dx, dy: a.dy, rotate: a.rotate, tiltX: a.tiltX, tiltY: a.tiltY, name: a.name });
    const p = await applyOps(a.project, [{ op: 'element.add', element: el }], a.baseRevision ?? current.revision);
    return ok({ revision: p.revision, element: p.elements.find((e) => e.id === el.id), next: 'Look at the result with render_frame; move, rotate or tilt the piece with update_element.' });
  }),
);

const shadowSchema = z.object({ color: z.string().describe('#rrggbbaa'), blur: z.number(), y: z.number() });

server.registerTool(
  'add_image',
  {
    description: 'Adds an image from a file on this Mac (PNG, JPEG, WebP, GIF, SVG; HEIC and TIFF are converted to PNG): an object, a photo, a hand holding the phone, a sticker. removeBackground=true first removes the background with macOS Vision (local; needs a distinct subject) and crops to the subject. Positioned in canvas pixels; without x and y it is centered in the image given by frame. Default w: 60% of the format width, height from the file. To put an object behind a phone use below with the phone id; to make it come out of the phone keep it on top (default) and overlap the edge.',
    inputSchema: {
      project,
      path: z.string().describe('Absolute path of the file'),
      removeBackground: z.boolean().optional(),
      frame: z.number().int().min(0).optional().describe('Image (0 = first) to center it in when x and y are missing'),
      x: z.number().optional(), y: z.number().optional(), w: z.number().positive().optional(),
      rotation: z.number().optional(),
      fit: z.enum(['contain', 'cover']).optional(),
      radius: z.number().min(0).optional(),
      flipX: z.boolean().optional(),
      dropShadow: shadowSchema.optional().describe('Shadow that follows the outline. With removeBackground and without this field you get a soft default shadow'),
      below: z.string().optional().describe('Element id: the image goes right below (behind) it'),
      name: z.string().optional(),
      baseRevision,
    },
  },
  guard(async (a) => {
    let source = path.resolve(a.path);
    let name = path.basename(source);
    // HEIC, TIFF and the like (phone photos): converted to PNG with sips, which every Mac has.
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(source) && !a.removeBackground) {
      const out = path.join(os.tmpdir(), `studio-${process.pid}-${Date.now()}.png`);
      const r = spawnSync('sips', ['-s', 'format', 'png', source, '--out', out], { encoding: 'utf8' });
      if (r.status !== 0) throw new ServiceError(422, `Unreadable format: ${name}. Use PNG, JPEG, WebP, GIF, SVG or HEIC.`, {});
      source = out;
      name = path.basename(name, path.extname(name)) + '.png';
    }
    const data = await fs.readFile(source);
    if (source !== path.resolve(a.path)) await fs.rm(source, { force: true });
    let file: string;
    let size: { width: number; height: number };
    if (a.removeBackground) {
      const r = await call<{ file: string; width: number; height: number }>('POST', `/api/projects/${a.project}/assets/lift?name=${encodeURIComponent(name)}`, undefined, data);
      file = r.file;
      size = r;
    } else {
      const r = await call<{ file: string; width?: number; height?: number }>('POST', `/api/projects/${a.project}/assets?name=${encodeURIComponent(name)}`, undefined, data);
      file = r.file;
      // An SVG does not state its size reliably: start square, then correct h.
      size = r.width && r.height ? { width: r.width, height: r.height } : { width: 1, height: 1 };
    }
    const current = await call<Project>('GET', `/api/projects/${a.project}`);
    const fmt = FORMATS[current.format] ?? FORMATS['iphone-6.9'];
    const w = Math.round(a.w ?? fmt.width * 0.6);
    const h = Math.round((w * size.height) / size.width);
    const fx = (a.frame ?? 0) * (fmt.width + current.cropGap);
    const element = {
      id: `image_${Math.random().toString(36).slice(2, 8)}`, name: a.name ?? path.basename(a.path, path.extname(a.path)).slice(0, 40), type: 'image', file,
      fit: a.fit ?? 'contain', radius: a.radius ?? 0,
      x: Math.round(a.x ?? fx + (fmt.width - w) / 2), y: Math.round(a.y ?? (fmt.height - h) / 2), w, h, rotation: a.rotation ?? 0, opacity: 1,
      ...(a.flipX ? { flipX: true } : {}),
      // A cutout object without a shadow looks pasted on: as in the editor, start with a soft shadow.
      ...(a.dropShadow ? { dropShadow: a.dropShadow } : a.removeBackground ? { dropShadow: { color: '#00000066', blur: Math.round(w * 0.05), y: Math.round(w * 0.03) } } : {}),
    };
    const index = a.below ? current.elements.findIndex((e) => e.id === a.below) : -1;
    if (a.below && index < 0) throw new ServiceError(404, `No element with id ${a.below}`, {});
    const p = await applyOps(a.project, [{ op: 'element.add', element, ...(index >= 0 ? { index } : {}) }], a.baseRevision ?? current.revision);
    return ok({ revision: p.revision, element: p.elements.find((e) => e.id === element.id), file: { ...size, path: file } });
  }),
);

server.registerTool(
  'remove_background',
  {
    description: 'Removes the background of an image already in the project (element of type image) with macOS Vision, locally: the file becomes a transparent PNG cropped to the subject, height adapts and a shadow following the outline is added. Can be undone in the editor.',
    inputSchema: { project, elementId: z.string(), baseRevision },
  },
  guard(async (a) => {
    const current = await call<Project>('GET', `/api/projects/${a.project}`);
    const el = current.elements.find((e) => e.id === a.elementId);
    if (!el || el.type !== 'image') throw new ServiceError(404, `No image with id ${a.elementId}`, {});
    const r = await call<{ file: string; width: number; height: number }>('POST', `/api/projects/${a.project}/assets/lift`, { file: el.file });
    const patch = { file: r.file, fit: 'contain', radius: 0, h: Math.round((el.w * r.height) / r.width), ...(el.dropShadow ? {} : { dropShadow: { color: '#00000066', blur: Math.round(el.w * 0.05), y: Math.round(el.w * 0.03) } }) };
    const p = await applyOps(a.project, [{ op: 'element.update', id: el.id, patch }], a.baseRevision ?? current.revision);
    return ok({ revision: p.revision, element: p.elements.find((e) => e.id === el.id) });
  }),
);

const OPERATIONS = ['project.update', 'frame.add', 'frame.remove', 'frame.update', 'frame.move', 'locale.add', 'locale.remove', 'scene.add', 'scene.remove', 'element.add', 'element.remove', 'element.update', 'element.move', 'text.set', 'capture.anchors', 'layout.set', 'layout.clear'] as const;

server.registerTool(
  'apply_operations',
  {
    description:
      'Applies low-level operations in one batch, the same ones the editor uses. Each operation is a flat object whose field "op" names it ("type" is only the kind of an element). Example: [{"op":"element.update","id":"title_1","patch":{"y":200}},{"op":"element.remove","id":"stars_1"},{"op":"scene.remove","scene":"list"}]. All or nothing: if one is wrong none is applied. Returns the elements touched; get_project has the rest. Values of op, with their other fields: project.update {patch:{name,cropGap,background,backgroundImage,format,sourceLocale,acceptedIssues}} (acceptedIssues: the complete list of accepted issue keys; backgroundImage: partial fields {x,y,w,h,opacity,repeat} merged into the current one, null removes it; choose its file with set_background_image), frame.add {frame:{id,name},index?}, frame.remove {id} (also removes its elements), frame.update {id,patch:{name}} (the name becomes the exported file name), frame.move {id,index}, locale.add {locale}, locale.remove {locale}, scene.add {scene}, scene.remove {scene}, element.add {element,index?,texts?:{locale:text}}, element.remove {id}, element.update {id,patch}, element.move {id,index}, text.set {id,locale,text}, capture.anchors {locale,scene,anchors:{name:{x,y,w,h}|null},merge?}, layout.set {locale,id,patch:{dx,dy,w,h,rotation,fontSize,hidden}} (single-language tweak; dx, dy are offsets), layout.clear {id,locale?}. element.add needs a unique id and every field of its type. Minimal elements (all also take id, name, x, y, w, rotation:0, opacity:1) — text: {type:"text",h,fontFamily:"\\"Avenir Next\\", sans-serif",fontSize:120,fontWeight:800,color:"#111111",align:"center",valign:"middle",lineHeight:1.08,letterSpacing:-1.5} with texts; phone: {type:"device",scene,bezel:"black",shadow:true,h:1} (height is computed); shape: {type:"shape",h,fill:{type:"solid",color:"#ff5a36"},radius:40}; graphic: {type:"graphic",graphic:"stars",color:"#ffc400",h}; lens: {type:"lens",scene,focusX:0.5,focusY:0.3,zoom:2.4,radius:60,ellipse:true,shadow:true,h}; cutout: {type:"cutout",scene,sx,sy,sw,sh,radius:40,h:1} (height is computed; to lift one from a phone use lift_from_device). To repeat an element in the next image: element.add of a copy with a new id and x increased by (format width + cropGap).',
    inputSchema: { project, operations: z.array(z.looseObject({ op: z.enum(OPERATIONS) })).min(1), baseRevision },
  },
  guard(async (a) => {
    const p = await applyOps(a.project, a.operations, a.baseRevision);
    // The whole project on every round is very long: the touched elements are enough.
    const touched = new Set((a.operations as { id?: string; element?: { id?: string } }[]).map((o) => o.element?.id ?? o.id));
    return ok({ revision: p.revision, applied: a.operations.length, frames: p.frames.map((f) => f.id), locales: p.locales, scenes: p.scenes, elements: p.elements.filter((e) => touched.has(String(e.id))) });
  }),
);

server.registerTool(
  'assign_capture',
  {
    description: 'Assigns a PNG on this Mac to a capture (scene) and a language: every capture needs one PNG per project language. Replaces the previous one without touching the layout.',
    inputSchema: {
      project,
      scene: z.string().describe('Stable scene name, e.g. "detail"'),
      locale: z.string(),
      path: z.string().describe('Absolute path of the PNG'),
      capturedLocale: z.string().optional().describe('Language the screen was really captured in, if known: the checks report a mismatch.'),
    },
  },
  guard(async (a) => {
    const data = await fs.readFile(path.resolve(a.path));
    const q = new URLSearchParams({ addScene: '1', source: `file ${path.basename(a.path)}`, ...(a.capturedLocale ? { declaredLocale: a.capturedLocale } : {}) });
    const r = await call<{ project: ProjectLike }>('PUT', `/api/projects/${a.project}/captures/${encodeURIComponent(a.locale)}/${encodeURIComponent(a.scene)}?${q}`, undefined, data);
    return ok({ revision: r.project.revision, capture: r.project.captures[a.locale]?.[a.scene] });
  }),
);

server.registerTool(
  'set_background_image',
  {
    description: 'Uses an image (PNG, JPEG, WebP, GIF) as the project background: above the background color, below every element, shared by all languages. At first it fills its box, centered. repeat=false: one image across the whole canvas; repeat=true: the same image behind every screenshot, with x,y,w,h relative to the first; when not given, a portrait photo repeats and a landscape one spans. Then move and resize it with x, y, w, h (canvas pixels; keep w/h in the file’s proportions) and opacity (0-1). remove=true removes it. In the result, scale above 1.5 means the file is small and the export may look blurry.',
    inputSchema: {
      project,
      path: z.string().optional().describe('Absolute path of the file. Without it, the current background is changed.'),
      repeat: z.boolean().optional(),
      x: z.number().optional(), y: z.number().optional(), w: z.number().positive().optional(), h: z.number().positive().optional(),
      opacity: z.number().min(0).max(1).optional(),
      remove: z.boolean().optional(),
      baseRevision,
    },
  },
  guard(async (a) => {
    if (a.remove) {
      const p = await applyOps(a.project, [{ op: 'project.update', patch: { backgroundImage: null } }], a.baseRevision);
      return ok({ revision: p.revision, backgroundImage: null });
    }
    let p: ProjectLike | undefined;
    if (a.path) {
      const data = await fs.readFile(path.resolve(a.path));
      const q = new URLSearchParams({ name: path.basename(a.path), ...(a.repeat !== undefined ? { repeat: a.repeat ? '1' : '0' } : {}) });
      p = (await call<{ project: ProjectLike }>('POST', `/api/projects/${a.project}/background?${q}`, undefined, data)).project;
    }
    const patch: Record<string, unknown> = {};
    for (const k of ['x', 'y', 'w', 'h', 'opacity'] as const) if (a[k] !== undefined) patch[k] = a[k];
    // With a new file, "repeat" has already been applied together with the placement.
    if (!a.path && a.repeat !== undefined) patch.repeat = a.repeat;
    if (Object.keys(patch).length > 0) p = await applyOps(a.project, [{ op: 'project.update', patch: { backgroundImage: patch } }], a.path ? undefined : a.baseRevision);
    if (!p) throw new ServiceError(422, 'Give path to choose a file, or x, y, w, h, opacity, repeat to change the current background, or remove.', {});
    const bg = p.backgroundImage as { w: number; h: number; width: number; height: number } | undefined;
    return ok({ revision: p.revision, backgroundImage: bg ?? null, ...(bg ? { scale: Math.round(Math.max(bg.w / bg.width, bg.h / bg.height) * 100) / 100 } : {}) });
  }),
);

server.registerTool(
  'capture_from_simulator',
  {
    description: 'Takes the screen currently shown in the iOS simulator and assigns it to a capture (scene) and a language. The app must already show the right screen in the right language. For several screens or languages use the capture script described in get_design_guide.',
    inputSchema: { project, scene: z.string(), locale: z.string(), udid: z.string().optional().describe('Only needed when several simulators are booted') },
  },
  guard(async (a) => {
    const r = await call<{ project: ProjectLike; device: unknown }>('POST', `/api/projects/${a.project}/captures/simulator`, { locale: a.locale, scene: a.scene, udid: a.udid, addScene: true });
    return ok({ revision: r.project.revision, device: r.device, capture: r.project.captures[a.locale]?.[a.scene] });
  }),
);

server.registerTool(
  'import_captures_folder',
  {
    description: 'Imports a folder laid out as <locale>/<scene>.png (e.g. it/detail.png, en-US/detail.png), with optional anchors in <locale>/<scene>.json: what the capture script produces. fastlane names ("iPhone 17 Pro Max-01Home.png") are accepted. New scenes are added to the project. Read "skipped": it says what was left out and why.',
    inputSchema: { project, folder: z.string().describe('Absolute path'), addLocales: z.boolean().optional().describe('Adds the languages found in the folder and missing in the project') },
  },
  guard(async (a) => {
    const r = await call<{ imported: unknown; anchors: unknown; skipped: unknown }>('POST', `/api/projects/${a.project}/captures/import-folder`, { folder: a.folder, addLocales: a.addLocales });
    return ok({ imported: r.imported, anchors: r.anchors, skipped: (r.skipped as { file: string; reason: string }[]).map((s) => ({ ...s, reason: agentError(s.reason) })) });
  }),
);

server.registerTool(
  'check_project',
  {
    description: 'Checks every language. Errors block the final export: missing or wrong-language captures, wrong sizes, empty, clipped or out-of-bounds texts, invented claims left from the template (text-placeholder). Warnings: sample text or sample cutouts left from the template, text too small for search results, low contrast measured on the pixels behind, overlapping texts, text over a phone screen, titles of different sizes, cutouts without an anchor or across two images. Every issue has a key: if you looked at it with render_frame and it is intended, add the key to acceptedIssues (apply_operations, project.update). Two errors can be accepted too, only after the user confirms: capture-duplicate when the app is not translated (the bare key "capture-duplicate" covers every capture) and text-placeholder when the claim happens to be true.',
    inputSchema: { project, locales: z.array(z.string()).optional() },
  },
  guard(async (a) => ok(plainIssues(await call('POST', `/api/projects/${a.project}/check`, { locales: a.locales })))),
);

server.registerTool(
  'render_preview',
  {
    description: 'PNG preview of one language’s images side by side, with an adjustable gap, as in the store. Missing captures are highlighted.',
    inputSchema: {
      project,
      locale: z.string(),
      gap: z.number().min(0).max(120).optional().describe('Pixels between images in the preview (0 = touching). Does not change the exported PNGs.'),
      frameWidth: z.number().min(120).max(600).optional().describe('Width of each image in the preview, default 280'),
    },
  },
  guard(async (a) => {
    await ensureService();
    const q = new URLSearchParams({ locale: a.locale, ...(a.gap !== undefined ? { gap: String(a.gap) } : {}), ...(a.frameWidth ? { frameWidth: String(a.frameWidth) } : {}) });
    const res = await fetch(`${BASE}/api/projects/${a.project}/preview.png?${q}`, { headers: { 'x-studio-client': 'mcp' } });
    if (!res.ok) throw new ServiceError(res.status, String(((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.status), {});
    return { content: [{ type: 'image' as const, data: Buffer.from(await res.arrayBuffer()).toString('base64'), mimeType: 'image/png' }] };
  }),
);

async function image(url: string, note?: string): Promise<Result> {
  await ensureService();
  const res = await fetch(BASE + url, { headers: { 'x-studio-client': 'mcp' } });
  if (!res.ok) throw new ServiceError(res.status, String(((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.status), {});
  const content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] = [
    { type: 'image', data: Buffer.from(await res.arrayBuffer()).toString('base64'), mimeType: 'image/png' },
  ];
  if (note) content.push({ type: 'text', text: note });
  return { content };
}

const sheetUrl = (id: string, q: Record<string, string>) => `/api/projects/${id}/sheet.png?${new URLSearchParams(q)}`;

server.registerTool(
  'render_frame',
  {
    description: 'Looks closely at one image in one language, as it will be exported. Use it after every significant change to judge hierarchy, title legibility, balance, and anything clipped or covered by mistake.',
    inputSchema: {
      project,
      locale: z.string(),
      frame: z.number().int().min(0).describe('Image index, from 0'),
      width: z.number().min(200).max(1320).optional().describe('Preview width in pixels, default 700'),
    },
  },
  guard(async (a) => image(sheetUrl(a.project, { locales: a.locale, frames: String(a.frame), fw: String(a.width ?? 700), labels: '0' }))),
);

server.registerTool(
  'render_locales',
  {
    description: 'Compares all languages: one row each, with all images or just one (frame). Shows whether a longer translation or a different capture breaks the layout: bad line breaks, cutouts pointing at the wrong place, texts shrunk too much.',
    inputSchema: {
      project,
      frame: z.number().int().min(0).optional().describe('One image only; all when missing'),
      locales: z.array(z.string()).optional().describe('Default: every project language'),
      width: z.number().min(120).max(800).optional().describe('Width of each image; default 240 with all images, 420 with one'),
    },
  },
  guard(async (a) => {
    const p = await call<Project>('GET', `/api/projects/${a.project}`);
    const q: Record<string, string> = { locales: (a.locales?.length ? a.locales : p.locales).join(','), fw: String(a.width ?? (a.frame === undefined ? 240 : 420)) };
    if (a.frame !== undefined) q.frames = String(a.frame);
    return image(sheetUrl(a.project, q));
  }),
);

server.registerTool(
  'render_store_view',
  {
    description: 'The first three images at the size of App Store search results on iPhone (about 115 points wide each), where most people see them. If the title is not readable at a glance here, or the three images do not tell one clear story, the set does not work.',
    inputSchema: { project, locale: z.string() },
  },
  guard(async (a) => {
    const p = await call<Project>('GET', `/api/projects/${a.project}`);
    const frames = p.frames.slice(0, 3).map((_, i) => i).join(',');
    return image(sheetUrl(a.project, { locales: a.locale, frames, fw: '230', gap: '12', labels: '0' }), 'Size of the iPhone search results (about 2× the real phone). Check: readable title, one promise per image, recognizable app.');
  }),
);

server.registerTool(
  'export_project',
  {
    description: 'Exports the PNGs, sorted by language and format. The final export is blocked while the checks find errors, and returns the list; draft=true exports a draft anyway, showing what is missing.',
    inputSchema: { project, draft: z.boolean().optional(), locales: z.array(z.string()).optional() },
  },
  guard(async (a) => ok(exportMessage(plainIssues(await call('POST', `/api/projects/${a.project}/export`, { draft: a.draft, locales: a.locales }))))),
);

await server.connect(new StdioServerTransport());
