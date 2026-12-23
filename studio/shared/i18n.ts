// Interface language. Texts are written in English inside t(): the English phrase
// is also the key, the translations are in shared/locales/.
// If the same English word has two meanings, the key carries the context after
// @@ ('Light@@weight'): in English only the part before it is shown.
// The service and the MCP server speak English; in the browser the user picks the
// language (src/i18n.ts).

import common from './locales/common.ts';
import editor from './locales/editor.ts';
import errors from './locales/errors.ts';
import inspector from './locales/inspector.ts';
import issues from './locales/issues.ts';
import names from './locales/names.ts';
import shell from './locales/shell.ts';
import sidebar from './locales/sidebar.ts';
import templateNames from './locales/template-names.ts';

export type Lang = 'it' | 'en' | 'es';

/** English phrase → [Italian, Spanish]. */
export type Entries = Record<string, readonly [string, string]>;

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'it', label: 'Italiano', short: 'IT' },
  { code: 'es', label: 'Español', short: 'ES' },
];

export const DICTIONARY: Entries = { ...shell, ...common, ...sidebar, ...names, ...issues, ...errors, ...editor, ...inspector, ...templateNames };

export function isLang(value: unknown): value is Lang {
  return value === 'it' || value === 'en' || value === 'es';
}

let current: Lang = 'en';
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  for (const listener of listeners) listener();
}

export function onLangChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type Params = Record<string, string | number>;

const numberFormats = new Map<Lang, Intl.NumberFormat>();
function formatNumber(n: number, lang: Lang): string {
  let f = numberFormats.get(lang);
  if (!f) {
    f = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, useGrouping: false });
    numberFormats.set(lang, f);
  }
  return f.format(n);
}

/** Text in the current language, with the {name} placeholders replaced. Without a translation it stays in English. */
export function t(text: string, params?: Params, lang: Lang = current): string {
  const entry = lang === 'en' ? undefined : DICTIONARY[text];
  const english = text.includes('@@') ? text.slice(0, text.indexOf('@@')) : text;
  const out = entry ? entry[lang === 'it' ? 0 : 1] || english : english;
  if (!params) return out;
  return out.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!(key in params)) return match;
    const value = params[key];
    return typeof value === 'number' ? formatNumber(value, lang) : value;
  });
}

/**
 * Marks a phrase to translate without translating it: for constants written outside
 * the components, which are translated where they are shown with t(value). The
 * translation checks find it like the phrases passed to t().
 */
export function tk<T extends string>(text: T): T {
  return text;
}

/** Placeholders found in a text, for the translation checks. */
export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}
