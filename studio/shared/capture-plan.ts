// Capture plan of an iOS app (a file written by the agent or by hand) and its
// preparation for one language. tools/capture-ios.ts runs it. The messages are in
// English: agents read them.

import { FORMATS, isValidSceneName } from './model.ts';

export type Selector = string | { id?: string; label?: string | Record<string, string>; contains?: string | Record<string, string>; type?: string; index?: number };

export interface CapturePlan {
  /** Path of the .app built for the simulator, relative to the plan file. */
  app?: string;
  bundleId?: string;
  locales: string[];
  format?: string;
  appearance?: 'light' | 'dark';
  /** Clean install before each language (default) or app data kept. */
  fresh?: boolean;
  /** Permissions granted before opening the app: photos, camera, location, contacts… */
  permissions?: string[];
  launchArguments?: string[];
  launchEnvironment?: Record<string, string>;
  timeout?: number;
  scenes: { name: string; relaunch?: boolean; settle?: number; steps?: Record<string, unknown>[]; anchors?: Record<string, Selector> }[];
}

const PLAN_KEYS = ['app', 'bundleId', 'locales', 'format', 'appearance', 'fresh', 'permissions', 'launchArguments', 'launchEnvironment', 'timeout', 'scenes'];
const SCENE_KEYS = ['name', 'relaunch', 'settle', 'steps', 'anchors'];
const STEP_KEYS = ['tap', 'press', 'wait', 'pause', 'type', 'into', 'swipe', 'on', 'scrollTo', 'back', 'open', 'alert', 'optional'];
const SELECTOR_KEYS = ['id', 'label', 'contains', 'type', 'index'];

/** Problems of the plan, all together: a typo is found before compiling. */
export function planProblems(plan: CapturePlan): string[] {
  const out: string[] = [];
  const unknown = (where: string, value: object, keys: string[]) => {
    for (const k of Object.keys(value)) if (!keys.includes(k)) out.push(`${where}: unknown field "${k}" (use ${keys.join(', ')})`);
  };
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return ['The plan must be a JSON object'];
  unknown('plan', plan, PLAN_KEYS);
  if (!Array.isArray(plan.locales) || !plan.locales.length || plan.locales.some((l) => !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(l))) out.push('locales: list of codes, e.g. ["en-US", "it"]');
  if (plan.format && !FORMATS[plan.format]) out.push(`format: use ${Object.keys(FORMATS).join(', ')}`);
  if (plan.appearance && !['light', 'dark'].includes(plan.appearance)) out.push('appearance: light or dark');
  if (!Array.isArray(plan.scenes) || !plan.scenes.length) return [...out, 'scenes: at least one {name, steps}'];
  const names = new Set<string>();
  const checkSelector = (where: string, s: unknown) => {
    if (typeof s === 'string') return;
    if (!s || typeof s !== 'object') return void out.push(`${where}: a selector is an identifier string or {id | label | contains, type?, index?}`);
    unknown(where, s, SELECTOR_KEYS);
    for (const k of ['label', 'contains'] as const) {
      const v = (s as Record<string, unknown>)[k];
      if (v && typeof v === 'object') for (const l of plan.locales ?? []) if (localized(v as Record<string, string>, l) === undefined) out.push(`${where}.${k}: no value for ${l}`);
    }
  };
  plan.scenes.forEach((scene, i) => {
    const where = `scenes[${i}]`;
    unknown(where, scene, SCENE_KEYS);
    if (!isValidSceneName(scene.name ?? '')) out.push(`${where}.name: lowercase letters, digits, "-" and "_"`);
    if (names.has(scene.name)) out.push(`${where}.name: "${scene.name}" is used twice`);
    names.add(scene.name);
    (scene.steps ?? []).forEach((step, n) => {
      const at = `${where}.steps[${n}]`;
      unknown(at, step, STEP_KEYS);
      if (!Object.keys(step).some((k) => !['optional', 'on', 'into'].includes(k))) out.push(`${at}: no action`);
      if (step.type && typeof step.type === 'object') for (const l of plan.locales ?? []) if (localized(step.type as Record<string, string>, l) === undefined) out.push(`${at}.type: no value for ${l}`);
      for (const k of ['tap', 'press', 'wait', 'scrollTo', 'into', 'on']) if (k in step) checkSelector(`${at}.${k}`, step[k]);
    });
    for (const [name, s] of Object.entries(scene.anchors ?? {})) checkSelector(`${where}.anchors.${name}`, s);
  });
  return out;
}

function localized(v: Record<string, string>, locale: string): string | undefined {
  return v[locale] ?? v[locale.split('-')[0]];
}

/** Fields that can have one value per language. */
const LOCALIZED = ['label', 'contains', 'type'];

/** Scenes with labels and typed texts in the given language: "label" can be {"en-US": "Settings", "it": "Impostazioni"}. */
export function scenesForLocale(plan: CapturePlan, locale: string): unknown[] {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, LOCALIZED.includes(k) && x && typeof x === 'object' && !Array.isArray(x) ? localized(x as Record<string, string>, locale) ?? '' : walk(x)]));
  };
  return walk(plan.scenes) as unknown[];
}

/** Arguments that open an iOS app in a language and its country, whatever the simulator uses. */
export function localeArguments(locale: string): string[] {
  const l = new Intl.Locale(locale);
  const region = l.region ?? l.maximize().region;
  return ['-AppleLanguages', `(${locale})`, '-AppleLocale', region ? `${l.language}_${region}` : l.language];
}
