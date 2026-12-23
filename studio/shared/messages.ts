// Warning messages: the English phrase with placeholders and the values stay in
// the warning, so the editor shows them in the interface language while the
// service and the agents read them in English.

import type { Issue } from './checks.ts';
import { DICTIONARY, Lang, Params, t } from './i18n.ts';
import { localeInfo } from './model.ts';

/**
 * Message of a warning. The {lang} placeholder receives a language code and shows
 * the name of the language.
 */
export function msg(text: string, params: Params = {}): Pick<Issue, 'message' | 'text' | 'params'> {
  return { message: issueText({ text, params }, 'en'), text, params };
}

/** The message of a warning in the interface language (or in the given one). */
export function issueText(issue: { message?: string; text?: string; params?: Params }, lang?: Lang): string {
  if (!issue.text) return issue.message ?? '';
  const params = { ...issue.params };
  if (typeof params.lang === 'string') params.lang = localeInfo(params.lang, lang).name;
  return t(issue.text, params, lang);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Recognizes a phrase with values inside: returns the phrase with {} in their place
 * and the values in order. {color} and the other names in braces are text.
 */
export function phraseMatcher(phrases: string[]): (message: string) => { phrase: string; values: string[] } | undefined {
  // Longer phrases first: a short one can be the beginning of another.
  const patterns = phrases
    .filter((p) => p.includes('{}'))
    .sort((a, b) => b.length - a.length)
    .map((phrase) => ({ phrase, re: new RegExp(`^${phrase.split('{}').map(escape).join('([\\s\\S]*?)')}$`) }));
  return (message) => {
    for (const { phrase, re } of patterns) {
      const m = re.exec(message);
      if (m) return { phrase, values: m.slice(1) };
    }
    return undefined;
  };
}

/** Puts the values, in order, in place of {}. */
export function fillPhrase(phrase: string, values: string[]): string {
  let i = 0;
  return phrase.replace(/\{\}/g, () => values[i++] ?? '');
}

const matchError = phraseMatcher(Object.keys(DICTIONARY));

/** A service or operation error in the interface language; an unknown one stays as it is. */
export function errorText(message: string, lang?: Lang): string {
  if (Object.hasOwn(DICTIONARY, message)) return t(message, undefined, lang);
  const found = matchError(message);
  return found ? fillPhrase(t(found.phrase, undefined, lang), found.values) : message;
}
