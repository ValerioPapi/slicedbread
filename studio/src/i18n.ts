// Interface language in the browser: chosen by the user and remembered by the
// browser; the first time it follows the system language, otherwise English.

import { useSyncExternalStore } from 'react';
import { Lang, getLang, isLang, onLangChange, setLang } from '../shared/i18n.ts';

const KEY = 'slicedbread.lang';

function systemLang(): Lang {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

/** To be called once when the editor starts. */
export function initLang(): void {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    stored = null;
  }
  applyLang(isLang(stored) ? stored : systemLang());
}

function applyLang(lang: Lang): void {
  setLang(lang);
  document.documentElement.lang = lang;
}

export function chooseLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Without browser storage the choice lasts until the page is closed.
  }
  applyLang(lang);
}

/** The current language; the component redraws when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(onLangChange, getLang, getLang);
}
