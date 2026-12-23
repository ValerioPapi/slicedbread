// Local service: the only access point to the project for the editor and MCP.
// It listens on 127.0.0.1 only.

import { execFile } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import http, { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { tk } from '../shared/i18n.ts';
import { FORMATS } from '../shared/model.ts';
import type { Op } from '../shared/ops.ts';
import { checkProject, closeBrowser, exportProject, previewPng, setBaseUrl, sheetPng, templatesPng } from './renderer.ts';
import { bootedSimulators, simulatorScreenshot } from './simulator.ts';
import { liftSubject } from './lift.ts';
import { getThumb, thumbKey } from './thumbs.ts';
import {
  DATA_DIR, HttpError, ProjectEvent, STUDIO_ROOT, applyProjectOps, createNewProject, deleteProject, events, getProject,
  imageSize, importCapturesFolder, listProjects, removeCapture, resolveInProject, saveAsTemplate, saveAsset, setBackgroundImage, saveFont, setCapture,
} from './store.ts';

export const PORT = Number(process.env.STUDIO_PORT ?? 4517);
const HOST = '127.0.0.1';
const DIST = path.join(STUDIO_ROOT, 'dist');
const MAX_BODY = 60 * 1024 * 1024;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json',
};

function json(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(data);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, tk('File too large'));
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const buf = await readBody(req);
  if (buf.length === 0) return {} as T;
  try {
    return JSON.parse(buf.toString('utf8')) as T;
  } catch {
    throw new HttpError(400, tk('Invalid JSON'));
  }
}

function sendFile(res: ServerResponse, file: string, cache: string): void {
  if (!existsSync(file) || !statSync(file).isFile()) throw new HttpError(404, tk('File not found'));
  res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': cache });
  createReadStream(file).pipe(res);
}

/** Local requests only: blocks DNS rebinding and pages from other sites. */
function guard(req: IncomingMessage): void {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) throw new HttpError(403, tk('Host not allowed'));
  const origin = req.headers.origin;
  if (origin) {
    let ok = false;
    try {
      ok = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname);
    } catch {
      ok = false;
    }
    if (!ok) throw new HttpError(403, tk('Origin not allowed'));
  }
}

type Handler = (ctx: { req: IncomingMessage; res: ServerResponse; url: URL; params: string[]; origin: string }) => Promise<void> | void;
const routes: { method: string; pattern: RegExp; handler: Handler }[] = [];
function route(method: string, pattern: string, handler: Handler): void {
  routes.push({ method, pattern: new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/]+)') + '$'), handler });
}

route('GET', '/api/health', ({ res }) => json(res, 200, { ok: true, name: 'slicedbread', dataDir: DATA_DIR, built: existsSync(path.join(DIST, 'index.html')) }));

// Catalog of the built-in templates: ?ids=paper,forest&format=iphone-6.9 (all of them if ids is missing).
route('GET', '/api/templates.png', async ({ res, url }) => {
  const png = await templatesPng((url.searchParams.get('ids') ?? '').split(',').filter(Boolean), url.searchParams.get('format') ?? undefined);
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
  res.end(png);
});

route('GET', '/api/formats', ({ res }) => json(res, 200, Object.values(FORMATS)));

// The thumbnail key goes in the image address: it changes when the project changes.
route('GET', '/api/projects', async ({ res }) => json(res, 200, (await listProjects()).map((p) => ({ ...p, thumb: thumbKey(p.id) }))));

route('POST', '/api/projects', async ({ req, res }) => {
  const body = await readJson<{ name?: string; format?: string; sourceLocale?: string; locales?: string[]; template?: string; lang?: string }>(req);
  json(res, 201, await createNewProject(body.name ?? '', body));
});

route('GET', '/api/projects/:id', ({ res, params }) => json(res, 200, getProject(params[0])));

route('POST', '/api/projects/:id/template', async ({ req, res, params }) => {
  const body = await readJson<{ name?: string }>(req);
  const t = await saveAsTemplate(params[0], body.name);
  json(res, 201, { id: t.id, name: t.name });
});

route('DELETE', '/api/projects/:id', async ({ res, params }) => {
  await deleteProject(params[0]);
  json(res, 200, { ok: true });
});

route('POST', '/api/projects/:id/ops', async ({ req, res, params, origin }) => {
  const body = await readJson<{ ops: Op[]; baseRevision?: number }>(req);
  json(res, 200, await applyProjectOps(params[0], body.ops, { baseRevision: body.baseRevision, origin }));
});

route('GET', '/api/projects/:id/events', ({ req, res, params }) => {
  const project = getProject(params[0]);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  const send = (e: ProjectEvent) => res.write(`data: ${JSON.stringify(e)}\n\n`);
  send({ project, origin: 'server' });
  const channel = `project:${params[0]}`;
  events.on(channel, send);
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(ping);
    events.off(channel, send);
  });
});

route('PUT', '/api/projects/:id/captures/:locale/:scene', async ({ req, res, url, params, origin }) => {
  const data = await readBody(req);
  const project = await setCapture(params[0], params[1], params[2], data, {
    declaredLocale: url.searchParams.get('declaredLocale') ?? undefined,
    origin: url.searchParams.get('source') ?? 'uploaded in the editor',
    clientOrigin: origin,
    addScene: url.searchParams.get('addScene') === '1',
  });
  json(res, 200, { project });
});

route('DELETE', '/api/projects/:id/captures/:locale/:scene', async ({ res, params, origin }) => {
  json(res, 200, { project: await removeCapture(params[0], params[1], params[2], origin) });
});

route('POST', '/api/projects/:id/captures/import-folder', async ({ req, res, params, origin }) => {
  const body = await readJson<{ folder: string; addLocales?: boolean }>(req);
  if (!body.folder) throw new HttpError(400, tk('Choose the folder to import'));
  json(res, 200, await importCapturesFolder(params[0], body.folder, { addLocales: body.addLocales, origin }));
});

route('POST', '/api/projects/:id/captures/simulator', async ({ req, res, params, origin }) => {
  const body = await readJson<{ locale: string; scene: string; udid?: string; addScene?: boolean }>(req);
  const shot = await simulatorScreenshot(body.udid);
  const project = await setCapture(params[0], body.locale, body.scene, shot.data, {
    origin: `simulator ${shot.device.name}`, clientOrigin: origin, addScene: body.addScene,
  });
  json(res, 200, { project, device: shot.device });
});

route('GET', '/api/simulators', async ({ res }) => json(res, 200, await bootedSimulators()));

route('POST', '/api/projects/:id/assets', async ({ req, res, url, params }) => {
  const data = await readBody(req);
  const file = await saveAsset(params[0], url.searchParams.get('name') ?? 'image.png', data);
  json(res, 201, { file, ...(imageSize(data) ?? {}) });
});

// Background removal with Vision: {file} of an image already in the project, or the bytes with ?name=.
route('POST', '/api/projects/:id/assets/lift', async ({ req, res, url, params }) => {
  const name = url.searchParams.get('name');
  const result = name
    ? await liftSubject(params[0], { data: await readBody(req), name })
    : await liftSubject(params[0], { file: (await readJson<{ file?: string }>(req)).file });
  json(res, 201, result);
});

route('POST', '/api/projects/:id/background', async ({ req, res, url, params, origin }) => {
  const repeat = url.searchParams.get('repeat');
  const project = await setBackgroundImage(params[0], url.searchParams.get('name') ?? 'background.png', await readBody(req), {
    repeat: repeat === null ? undefined : repeat === '1' || repeat === 'true',
    origin,
  });
  json(res, 201, { project });
});

route('POST', '/api/projects/:id/fonts', async ({ req, res, url, params, origin }) => {
  json(res, 201, { project: await saveFont(params[0], url.searchParams.get('name') ?? 'font.ttf', await readBody(req), origin) });
});

route('POST', '/api/projects/:id/check', async ({ req, res, params }) => {
  const body = await readJson<{ locales?: string[] }>(req);
  json(res, 200, await checkProject(params[0], body.locales));
});

route('POST', '/api/projects/:id/export', async ({ req, res, params }) => {
  const body = await readJson<{ draft?: boolean; locales?: string[] }>(req);
  json(res, 200, await exportProject(params[0], body));
});

// ?locales=it,en-US&frames=0,2&fw=400&gap=16&labels=1
route('GET', '/api/projects/:id/sheet.png', async ({ res, url, params }) => {
  const q = url.searchParams;
  const project = getProject(params[0]);
  const png = await sheetPng(params[0], {
    locales: (q.get('locales') ?? project.sourceLocale).split(',').filter(Boolean),
    frames: q.get('frames') ? q.get('frames')!.split(',').map(Number) : undefined,
    frameWidth: q.get('fw') ? Number(q.get('fw')) : undefined,
    gap: q.get('gap') ? Number(q.get('gap')) : undefined,
    labels: q.get('labels') !== '0',
  });
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
  res.end(png);
});

route('GET', '/api/projects/:id/preview.png', async ({ res, url, params }) => {
  const q = url.searchParams;
  const project = getProject(params[0]);
  const png = await previewPng(params[0], q.get('locale') ?? project.sourceLocale, {
    gap: q.has('gap') ? Number(q.get('gap')) : undefined,
    frameWidth: q.has('frameWidth') ? Number(q.get('frameWidth')) : undefined,
  });
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
  res.end(png);
});

// Thumbnail for "Your projects". With ?v equal to the current key, the browser keeps it in cache.
route('GET', '/api/projects/:id/thumb.png', async ({ req, res, url, params }) => {
  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) abort.abort();
  });
  const { png, key } = await getThumb(params[0], abort.signal);
  if (res.destroyed) return;
  const etag = `"${key}"`;
  const headers = { etag, 'cache-control': url.searchParams.get('v') === key ? 'private, max-age=31536000, immutable' : 'no-cache' };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, { ...headers, 'content-type': 'image/png' });
  res.end(png);
});

route('POST', '/api/projects/:id/reveal', async ({ req, res, params }) => {
  const body = await readJson<{ path?: string }>(req);
  const target = resolveInProject(params[0], body.path ?? '.');
  if (!existsSync(target)) throw new HttpError(404, tk('Folder not found'));
  execFile('open', [target]);
  json(res, 200, { ok: true });
});

const server = http.createServer(async (req, res) => {
  try {
    guard(req);
    const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
    const pathname = decodeURIComponent(url.pathname);
    const origin = String(req.headers['x-studio-client'] ?? 'unknown');

    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.pattern.exec(pathname);
        if (m) {
          await r.handler({ req, res, url, params: m.slice(1), origin });
          return;
        }
      }
      throw new HttpError(404, tk('Route not found'));
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, tk('Method not allowed'));

    // Project files: captures, images, fonts.
    const files = /^\/files\/([^/]+)\/(.+)$/.exec(pathname);
    if (files) {
      sendFile(res, resolveInProject(files[1], files[2]), 'no-cache');
      return;
    }

    // Built editor.
    if (!existsSync(path.join(DIST, 'index.html'))) {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('The editor is not built yet. Run "npm run build" in the studio folder, then reload.');
      return;
    }
    const asset = path.resolve(DIST, '.' + pathname);
    if (asset.startsWith(DIST + path.sep) && existsSync(asset) && statSync(asset).isFile()) {
      sendFile(res, asset, pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    } else {
      sendFile(res, path.join(DIST, 'index.html'), 'no-cache');
    }
  } catch (e) {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (e instanceof HttpError) json(res, e.status, { error: e.message, ...e.extra });
    else {
      console.error(e);
      json(res, 500, { error: (e as Error).message ?? 'Internal error' });
    }
  }
});

server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use: the service is probably already running at http://${HOST}:${PORT}`);
    process.exit(2);
  }
  throw e;
});

server.listen(PORT, HOST, () => {
  setBaseUrl(`http://${HOST}:${PORT}`);
  console.log(`Sliced Bread Studio  →  http://${HOST}:${PORT}`);
  console.log(`Projects in          →  ${DATA_DIR}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void closeBrowser().finally(() => process.exit(0));
  });
}
