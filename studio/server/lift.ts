// Lifts the subject of a photo with Vision, locally (tools/lift-subject.swift).
// The program is compiled the first time it is needed and stays in .cache/.

import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { tk } from '../shared/i18n.ts';
import { HttpError, resolveInProject, saveAsset } from './store.ts';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'tools', 'lift-subject.swift');
const BINARY = path.join(ROOT, '.cache', 'lift-subject');

let building: Promise<void> | null = null;

async function ensureBinary(): Promise<void> {
  if (existsSync(BINARY) && statSync(BINARY).mtimeMs >= statSync(SOURCE).mtimeMs) return;
  building ??= (async () => {
    await fs.mkdir(path.dirname(BINARY), { recursive: true });
    try {
      await run('swiftc', ['-O', SOURCE, '-o', BINARY], { timeout: 180_000 });
    } catch (e) {
      throw new HttpError(500, `Could not build the background remover (it needs Xcode or the Command Line Tools): ${(e as Error).message.split('\n')[0]}`);
    }
  })().finally(() => {
    building = null;
  });
  return building;
}

export interface LiftResult {
  file: string;
  width: number;
  height: number;
}

/** Cuts out an image and saves it among the project assets as a transparent PNG. */
export async function liftSubject(id: string, input: { file?: string; data?: Buffer; name?: string }): Promise<LiftResult> {
  await ensureBinary();
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-lift-'));
  try {
    let source: string;
    if (input.file) {
      source = resolveInProject(id, input.file);
      if (!existsSync(source)) throw new HttpError(404, `File not found in the project: ${input.file}`);
    } else if (input.data) {
      source = path.join(tmp, `in-${randomBytes(3).toString('hex')}${path.extname(input.name ?? '.png') || '.png'}`);
      await fs.writeFile(source, input.data);
    } else throw new HttpError(422, tk('Choose a project file or an image'));
    const out = path.join(tmp, 'out.png');
    let stdout: string;
    try {
      ({ stdout } = await run(BINARY, [source, out], { timeout: 120_000 }));
    } catch (e) {
      const err = e as { code?: number; stderr?: string; message: string };
      if (err.code === 2) throw new HttpError(422, tk('No subject found in the image: use a photo with an object, person or animal that stands out clearly from the background.'));
      throw new HttpError(500, `Could not remove the background: ${(err.stderr || err.message).trim().split('\n')[0]}`);
    }
    const size = JSON.parse(stdout.trim()) as { width: number; height: number };
    const base = path.basename(input.file ?? input.name ?? 'subject', path.extname(input.file ?? input.name ?? '')).replace(/-[0-9a-f]{6}$/, '');
    const file = await saveAsset(id, `${base}-cutout.png`, await fs.readFile(out));
    return { file, width: size.width, height: size.height };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
