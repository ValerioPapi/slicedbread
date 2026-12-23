// Thumbnails of "Your projects".
//
// Drawing every project live on the home page would cost too much with many
// projects: each open capture takes about 15 MB of memory. Instead, every project
// has a small PNG in its folder (.thumb.png), drawn with the same engine as the
// export and redone only when its key changes: project revision plus interface
// version (dist/index.html), so a change in how things are drawn also redoes the
// thumbnails.
//
// Requests go into their own queue, one at a time and only when exports and
// checks have no render waiting. A request abandoned by the home page (card
// scrolled out of view, page closed) removes the project from the queue if nobody
// else is waiting for it.

import { randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { renderThumb, whenIdle } from './renderer.ts';
import { HttpError, STUDIO_ROOT, getProject, projectDir } from './store.ts';

export const THUMB_FILE = '.thumb.png';
const META_FILE = '.thumb.json';

let distDir = path.join(STUDIO_ROOT, 'dist');
/** For the tests: the build folder that acts as the interface version. */
export function setThumbDist(dir: string): void {
  distDir = dir;
}

function buildStamp(): string {
  try {
    const s = statSync(path.join(distDir, 'index.html'));
    return `${Math.round(s.mtimeMs).toString(36)}${s.size.toString(36)}`;
  } catch {
    return 'dev';
  }
}

/** Key of a project's current thumbnail: it changes with every edit and every new build. */
export function thumbKey(id: string): string {
  return `${getProject(id).revision}-${buildStamp()}`;
}

async function readCached(id: string, key: string): Promise<Buffer | null> {
  const dir = projectDir(id);
  try {
    const meta = JSON.parse(await fs.readFile(path.join(dir, META_FILE), 'utf8')) as { key?: string };
    if (meta.key !== key) return null;
    return await fs.readFile(path.join(dir, THUMB_FILE));
  } catch {
    return null;
  }
}

async function writeAtomic(file: string, data: string | Buffer): Promise<void> {
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

interface Job {
  id: string;
  waiters: number;
  promise: Promise<{ png: Buffer; key: string }>;
  resolve(v: { png: Buffer; key: string }): void;
  reject(e: unknown): void;
}

const queue: Job[] = [];
const jobs = new Map<string, Job>();
let working = false;
let rendered = 0;

/** Thumbnails drawn since the service started (for the tests). */
export function thumbsRendered(): number {
  return rendered;
}

async function work(): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (let job = queue.shift(); job; job = queue.shift()) {
      jobs.delete(job.id);
      if (job.waiters <= 0) {
        job.reject(new HttpError(499, 'Thumbnail no longer needed'));
        continue;
      }
      try {
        const key = existsSync(projectDir(job.id)) ? thumbKey(job.id) : '';
        // Another request may have written it in the meantime.
        const cached = key ? await readCached(job.id, key) : null;
        if (cached) {
          job.resolve({ png: cached, key });
          continue;
        }
        const { png, revision } = await whenIdle(() => renderThumb(job.id));
        rendered++;
        const madeKey = `${revision}-${buildStamp()}`;
        const dir = projectDir(job.id);
        // The project may have ended up in the trash during the render.
        if (existsSync(dir)) {
          await writeAtomic(path.join(dir, THUMB_FILE), png);
          await writeAtomic(path.join(dir, META_FILE), JSON.stringify({ key: madeKey }) + '\n');
        }
        job.resolve({ png, key: madeKey });
      } catch (e) {
        job.reject(e);
      }
    }
  } finally {
    working = false;
  }
}

/**
 * Project thumbnail: the saved one right away if it is still valid, otherwise
 * drawn in the queue. `signal` says that the requester no longer wants it.
 */
export async function getThumb(id: string, signal?: AbortSignal): Promise<{ png: Buffer; key: string }> {
  const key = thumbKey(id);
  const cached = await readCached(id, key);
  if (cached) return { png: cached, key };

  let job = jobs.get(id);
  if (!job) {
    let resolve!: Job['resolve'];
    let reject!: Job['reject'];
    const promise = new Promise<{ png: Buffer; key: string }>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // A requester that gives up must not leave an unhandled rejection.
    promise.catch(() => undefined);
    job = { id, waiters: 0, promise, resolve, reject };
    jobs.set(id, job);
    queue.push(job);
  }
  const current = job;
  current.waiters++;
  let left = false;
  const leave = () => {
    if (left) return;
    left = true;
    current.waiters--;
  };
  if (signal?.aborted) leave();
  else signal?.addEventListener('abort', leave, { once: true });
  void work();
  try {
    return await current.promise;
  } finally {
    signal?.removeEventListener('abort', leave);
    leave();
  }
}
