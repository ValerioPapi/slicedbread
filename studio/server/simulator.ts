// Capture from the iOS simulator through simctl.

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { tk } from '../shared/i18n.ts';
import { HttpError } from './store.ts';

const run = promisify(execFile);

export interface SimDevice {
  udid: string;
  name: string;
  runtime: string;
}

export async function bootedSimulators(): Promise<SimDevice[]> {
  let stdout: string;
  try {
    ({ stdout } = await run('xcrun', ['simctl', 'list', 'devices', 'booted', '-j'], { timeout: 15_000 }));
  } catch (e) {
    throw new HttpError(500, `simctl is not available: ${(e as Error).message.split('\n')[0]}`);
  }
  const data = JSON.parse(stdout) as { devices: Record<string, { udid: string; name: string; state: string }[]> };
  const out: SimDevice[] = [];
  for (const [runtime, list] of Object.entries(data.devices)) {
    for (const d of list) {
      if (d.state === 'Booted') out.push({ udid: d.udid, name: d.name, runtime: runtime.replace(/^.*SimRuntime\./, '').replace(/-/g, '.').replace('iOS.', 'iOS ') });
    }
  }
  return out;
}

export async function simulatorScreenshot(udid?: string): Promise<{ data: Buffer; device: SimDevice }> {
  const devices = await bootedSimulators();
  if (devices.length === 0) throw new HttpError(409, tk('No simulator is running. Open the app in the simulator and try again.'));
  const device = udid ? devices.find((d) => d.udid === udid) : devices[0];
  if (!device) throw new HttpError(404, tk('The selected simulator isn’t running.'));
  if (!udid && devices.length > 1) throw new HttpError(409, `Several simulators are running (${devices.map((d) => d.name).join(', ')}): choose which one to use.`, { devices });
  const tmp = path.join(os.tmpdir(), `studio-sim-${process.pid}-${Date.now()}.png`);
  try {
    await run('xcrun', ['simctl', 'io', device.udid, 'screenshot', '--type=png', tmp], { timeout: 30_000 });
    return { data: await fs.readFile(tmp), device };
  } catch (e) {
    throw new HttpError(500, `Capture failed: ${(e as Error).message.split('\n')[0]}`);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}
