// Captures the screens of an iOS app in all the languages of a JSON plan, without
// touching the app's Xcode project. It uses a dedicated simulator, created the first
// time: the user's own simulators and their data stay as they are.
//
//   npm --prefix <studio> run capture -- <plan.json> [--out <folder>] [--locale it] [--udid <UDID>] [--inspect]
//
// It produces <out>/<language>/<scene>.png and .json (anchors), ready for import_captures_folder.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { type CapturePlan, localeArguments, planProblems, scenesForLocale } from '../shared/capture-plan.ts';
import { FORMATS } from '../shared/model.ts';

const STUDIO = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(STUDIO, '.cache', 'capture-ios');

/** Devices that give exactly the pixels of each format, preferred one first. */
const DEVICES: Record<string, RegExp[]> = {
  'iphone-6.9': [/^iPhone 1[67] Pro Max$/],
  'iphone-6.5': [/^iPhone 14 Plus$/, /^iPhone 1[23] Pro Max$/],
  'iphone-6.3': [/^iPhone 17( Pro)?$/, /^iPhone 16 Pro$/],
  'ipad-13': [/^iPad Pro 13-inch/],
};

class Stop extends Error {}
const say = (s: string) => console.log(s);
const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 240_000 });
const quiet = (...args: string[]) => {
  try {
    simctl(...args);
  } catch {
    /* optional */
  }
};

interface Device { udid: string; name: string; state: string; deviceTypeIdentifier: string }

function devices(): { runtime: string; version: number[]; device: Device }[] {
  const data = JSON.parse(simctl('list', 'devices', 'available', '-j')) as { devices: Record<string, Device[]> };
  return Object.entries(data.devices)
    .filter(([r]) => r.includes('SimRuntime.iOS-'))
    .flatMap(([runtime, list]) => list.map((device) => ({ runtime, version: runtime.split('iOS-')[1].split('-').map(Number), device })))
    .sort((a, b) => b.version[0] - a.version[0] || (b.version[1] ?? 0) - (a.version[1] ?? 0));
}

/** The simulator dedicated to the format, created if missing. */
function dedicated(format: string): string {
  const name = `Sliced Bread Studio ${format}`;
  const all = devices();
  const mine = all.find((d) => d.device.name === name);
  if (mine) return mine.device.udid;
  for (const pattern of DEVICES[format]) {
    const like = all.find((d) => pattern.test(d.device.name));
    if (!like) continue;
    say(`Creating the simulator "${name}" (${like.device.name}, iOS ${like.version.join('.')}). Remove it any time with: xcrun simctl delete "${name}"`);
    return simctl('create', name, like.device.deviceTypeIdentifier, like.runtime).trim();
  }
  throw new Stop(`No simulator for ${format}. Install an iOS runtime in Xcode > Settings > Components, and a device like ${DEVICES[format].map((r) => r.source).join(' or ')}.`);
}

/** Builds the plan reader; the second time it is almost instant. */
function buildRunner(): string {
  const derived = path.join(CACHE, 'DerivedData');
  const log = path.join(CACHE, 'build.log');
  fs.mkdirSync(CACHE, { recursive: true });
  const r = spawnSync('xcodebuild', ['build-for-testing', '-project', path.join(STUDIO, 'capture-ios', 'CaptureKit.xcodeproj'), '-scheme', 'CaptureKit', '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', derived], { encoding: 'utf8', maxBuffer: 1 << 28 });
  fs.writeFileSync(log, `${r.stdout}\n${r.stderr}`);
  if (r.status !== 0) throw new Stop(`Could not build the capture runner. ${/error: .*/.exec(r.stdout + r.stderr)?.[0] ?? r.error?.message ?? ''}\nLog: ${log}`);
  const products = path.join(derived, 'Build', 'Products');
  const files = fs.readdirSync(products).filter((f) => f.endsWith('.xctestrun')).map((f) => path.join(products, f));
  files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (!files[0]) throw new Stop(`No .xctestrun in ${products}`);
  return files[0];
}

function plist(app: string, key: string): string {
  try {
    return execFileSync('plutil', ['-extract', key, 'raw', '-o', '-', path.join(app, 'Info.plist')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function main(): void {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, locale: { type: 'string', multiple: true }, udid: { type: 'string' }, inspect: { type: 'boolean' } } });
  if (!positionals[0]) throw new Stop('Usage: npm --prefix <studio> run capture -- /absolute/path/plan.json [--out <folder>] [--locale it] [--inspect]');
  // npm --prefix changes the current folder: relative paths start from where the command was given.
  const from = process.env.INIT_CWD ?? process.cwd();
  const planFile = path.resolve(from, positionals[0]);
  let plan: CapturePlan;
  try {
    plan = JSON.parse(fs.readFileSync(planFile, 'utf8')) as CapturePlan;
  } catch (e) {
    throw new Stop(`Cannot read the plan ${planFile}: ${(e as Error).message}`);
  }
  const problems = planProblems(plan);
  if (problems.length) throw new Stop(`The plan has problems:\n- ${problems.join('\n- ')}`);
  const wanted = values.locale?.length ? values.locale : plan.locales;
  for (const l of wanted) if (!plan.locales.includes(l)) throw new Stop(`${l} is not in the plan's locales`);
  const locales = values.inspect ? wanted.slice(0, 1) : wanted;
  if (values.inspect) plan = { ...plan, scenes: [{ name: 'inspect', settle: 2 }] };

  const app = plan.app ? path.resolve(path.dirname(planFile), plan.app) : undefined;
  if (app && !fs.existsSync(path.join(app, 'Info.plist'))) throw new Stop(`No app at ${app}. Build it for the simulator first, e.g. xcodebuild -scheme <Scheme> -destination 'generic/platform=iOS Simulator' -derivedDataPath <folder> build`);
  if (!app && !(values.udid && plan.bundleId)) throw new Stop('Set "app" in the plan (path of the .app built for the simulator), or pass --udid with a "bundleId" already installed there.');
  if (app && !plist(app, 'CFBundleSupportedPlatforms.0').includes('Simulator')) throw new Stop(`${app} is not a simulator build (iphonesimulator SDK).`);
  const bundleId = plan.bundleId ?? (app ? plist(app, 'CFBundleIdentifier') : '');
  if (!bundleId) throw new Stop('No bundle identifier: set "bundleId" in the plan.');
  const format = FORMATS[plan.format ?? 'iphone-6.9'];
  const out = path.resolve(from, values.out ?? path.join(path.dirname(planFile), 'captures'));

  const runner = buildRunner();
  const udid = values.udid ?? dedicated(format.id);
  const wasBooted = devices().some((d) => d.device.udid === udid && d.device.state === 'Booted');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-capture-'));
  const warnings: string[] = [];
  const shas = new Map<string, string>();
  let failed = false;
  try {
    say(`Simulator ${udid}${wasBooted ? '' : ': starting (the first time takes a minute)'}`);
    try {
      simctl('bootstatus', udid, '-b');
    } catch {
      // After days the simulator service may have a dead connection: the first start fails and renews it.
      execFileSync('sleep', ['3']);
      simctl('bootstatus', udid, '-b');
    }
    simctl('ui', udid, 'appearance', plan.appearance ?? 'light');
    quiet('status_bar', udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100', '--cellularBars', '4', '--wifiBars', '3');
    for (const [n, locale] of locales.entries()) {
      // On a simulator given by the user, the app data is erased only if the plan asks for it.
      const fresh = plan.fresh ?? !values.udid;
      if (app && (fresh || n === 0)) {
        if (fresh) quiet('uninstall', udid, bundleId);
        simctl('install', udid, app);
      }
      for (const p of plan.permissions ?? []) {
        try {
          simctl('privacy', udid, 'grant', p, bundleId);
        } catch {
          warnings.push(`permission "${p}" could not be granted: use an {"alert": "allow"} step (notifications always need it)`);
        }
      }
      const dir = path.join(work, locale);
      fs.mkdirSync(dir, { recursive: true });
      const ready = path.join(work, `${locale}.json`);
      fs.writeFileSync(ready, JSON.stringify({ bundleId, out: dir, launchArguments: [...localeArguments(locale), ...(plan.launchArguments ?? [])], launchEnvironment: plan.launchEnvironment ?? {}, timeout: plan.timeout, scenes: scenesForLocale(plan, locale) }));
      const r = spawnSync('xcodebuild', ['test-without-building', '-xctestrun', runner, '-destination', `id=${udid}`, '-parallel-testing-enabled', 'NO', '-resultBundlePath', path.join(work, `${locale}.xcresult`)], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600_000, env: { ...process.env, TEST_RUNNER_STUDIO_PLAN: ready } });
      fs.writeFileSync(path.join(CACHE, `test-${locale}.log`), `${r.stdout}\n${r.stderr}`);
      const resultFile = path.join(dir, 'debug', 'result.json');
      const result = fs.existsSync(resultFile) ? (JSON.parse(fs.readFileSync(resultFile, 'utf8')) as { scenes: string[]; error?: string; failedScene?: string }) : { scenes: [], error: `the runner stopped: ${/error: .*/.exec(r.stdout + r.stderr)?.[0] ?? 'see the log'} (${path.join(CACHE, `test-${locale}.log`)})` };

      const target = path.join(out, locale);
      // A folder with a leading dot is not imported.
      const debug = path.join(out, '.debug', locale);
      fs.rmSync(debug, { recursive: true, force: true });
      if (fs.existsSync(path.join(dir, 'debug'))) fs.cpSync(path.join(dir, 'debug'), debug, { recursive: true });
      if (values.inspect) {
        if (fs.existsSync(path.join(dir, 'inspect.png'))) fs.copyFileSync(path.join(dir, 'inspect.png'), path.join(debug, 'inspect.png'));
      } else {
        fs.mkdirSync(target, { recursive: true });
        for (const scene of result.scenes) {
          for (const ext of ['png', 'json']) fs.copyFileSync(path.join(dir, `${scene}.${ext}`), path.join(target, `${scene}.${ext}`));
          const png = fs.readFileSync(path.join(target, `${scene}.png`));
          const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
          const anchors = Object.keys((JSON.parse(fs.readFileSync(path.join(target, `${scene}.json`), 'utf8')) as { anchors: object }).anchors);
          say(`  ${locale}/${scene}.png  ${w}×${h}  ${anchors.length} anchors${anchors.length ? `: ${anchors.slice(0, 8).join(', ')}${anchors.length > 8 ? '…' : ''}` : ''}`);
          if (w !== format.width || h !== format.height) warnings.push(`${locale}/${scene} is ${w}×${h}, ${format.id} wants ${format.width}×${format.height}`);
          const sha = createHash('sha256').update(png).digest('hex');
          const same = shas.get(`${scene}:${sha}`);
          if (same) warnings.push(`${scene} is identical in ${same} and ${locale}: the app may not be translated`);
          else shas.set(`${scene}:${sha}`, locale);
        }
      }
      if (result.error) {
        failed = true;
        say(`  ${locale} FAILED: ${result.error}`);
        if (result.failedScene) say(`    What was on screen: ${path.join(debug, `${result.failedScene}-failed.png`)}\n    Elements you can select: ${path.join(debug, `${result.failedScene}-failed.txt`)}`);
        // The same step would fail in every language: fix the plan and try again.
        break;
      }
    }
  } finally {
    quiet('status_bar', udid, 'clear');
    if (!wasBooted) quiet('shutdown', udid);
    fs.rmSync(work, { recursive: true, force: true });
  }
  for (const w of new Set(warnings)) say(`Warning: ${w}`);
  if (failed) process.exitCode = 1;
  else if (values.inspect) say(`First screen: ${path.join(out, '.debug', locales[0], 'inspect.png')}\nElements you can select: ${path.join(out, '.debug', locales[0], 'inspect.txt')}`);
  else say(`Done. Next: import_captures_folder with folder ${out}`);
}

try {
  main();
} catch (e) {
  const err = e as Error & { stderr?: string };
  console.error(err instanceof Stop ? err.message : `${err.message}${err.stderr ? `\n${err.stderr}` : ''}`);
  process.exitCode = 1;
}
