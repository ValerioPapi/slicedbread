// The captures seen as a table: one row per capture (app screen), one cell per
// language. The editor and MCP read the same table.

import { staticChecks, type Issue } from './checks.ts';
import { type Lang, t, tk } from './i18n.ts';
import { issueText } from './messages.ts';
import { isValidSceneName, type Project } from './model.ts';
import { applyAccepted } from './quality.ts';

/** ok = ready · warning = usable · error = to be replaced · missing = needed and not there · empty = not there but no device uses it. */
export type CaptureCellStatus = 'ok' | 'warning' | 'error' | 'missing' | 'empty';

export interface CaptureCell {
  locale: string;
  status: CaptureCellStatus;
  /** Short text for the cell, in the current language (English in the service). */
  label: string;
  /** Full messages of the checks. */
  problems: string[];
}

export interface CaptureRow {
  scene: string;
  /** Names of the devices that show this capture. */
  usedBy: string[];
  cells: CaptureCell[];
}

const SHORT: Partial<Record<Issue['code'], string>> = {
  'capture-locale': tk('Wrong language'),
  'capture-duplicate': tk('Same as another language'),
};

export function captureMatrix(p: Project, lang?: Lang): CaptureRow[] {
  const issues = applyAccepted(p, staticChecks(p)).filter((i) => i.scene && i.locale && i.code.startsWith('capture-'));
  return p.scenes.map((scene) => {
    const usedBy = p.elements.flatMap((e) => ((e.type === 'device' || e.type === 'lens' || e.type === 'cutout') && e.scene === scene ? [e.name] : []));
    const cells = p.locales.map((locale): CaptureCell => {
      const cap = p.captures[locale]?.[scene];
      if (!cap) {
        const used = usedBy.length > 0;
        return { locale, status: used ? 'missing' : 'empty', label: used ? t('Missing', undefined, lang) : t('Empty', undefined, lang), problems: used ? [t('The capture "{scene}" is missing for {code}.', { scene, code: locale }, lang)] : [] };
      }
      const mine = issues.filter((i) => i.scene === scene && i.locale === locale);
      const worst = mine.find((i) => i.severity === 'error') ?? mine[0];
      const size = `${cap.width}×${cap.height}`;
      const short = worst && SHORT[worst.code];
      const label = !worst ? size : short ? t(short, undefined, lang) : worst.severity === 'error' ? t('Wrong proportions', undefined, lang) : t('{size} · rescaled', { size }, lang);
      return { locale, status: !worst ? 'ok' : worst.severity, label, problems: mine.map((i) => issueText(i, lang)) };
    });
    return { scene, usedBy, cells };
  });
}

const norm = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join('-');

/**
 * Gets capture and language from a file name: "it/list.png", "list-it.png",
 * "en-US_detail.png". Returns only what it recognizes without ambiguity.
 */
export function guessCapture(fileName: string, locales: string[], scenes: string[]): { locale?: string; scene?: string } {
  const padded = `-${norm(fileName.replace(/\.[a-z0-9]+$/i, ''))}-`;
  const has = (word: string) => !!word && padded.includes(`-${norm(word)}-`);
  let found = locales.filter(has);
  if (found.length === 0) found = locales.filter((l) => has(l.split('-')[0]));
  const scene = [...scenes].sort((a, b) => b.length - a.length).find(has);
  return { locale: found.length === 1 ? found[0] : undefined, scene };
}

/**
 * Matches language folders with the project languages. Exact name first; then "en"
 * and "en-US" stand for each other only if one of the two has no country and there
 * is a single choice. Two different variants (en-US, en-GB) never do.
 */
export function matchLocaleFolders(folders: string[], locales: string[]): { folder: string; locale?: string; candidates: string[] }[] {
  const taken = new Set(folders.filter((f) => locales.includes(f)));
  return folders.map((folder) => {
    if (locales.includes(folder)) return { folder, locale: folder, candidates: [] };
    const [base] = folder.split('-');
    const candidates = locales.filter((l) => !taken.has(l) && l.split('-')[0] === base && (folder === base || l === base));
    if (candidates.length !== 1) return { folder, candidates };
    taken.add(candidates[0]);
    return { folder, locale: candidates[0], candidates };
  });
}

/**
 * Capture name from a file name. fastlane snapshot names start with the device
 * ("iPhone 17 Pro Max-01Login.png").
 */
export function sceneFromFileName(file: string): { scene?: string; device?: string } {
  const stem = file.replace(/\.[a-z0-9]+$/i, '');
  const fastlane = /^((?:iPhone|iPad|Apple Watch)\b.*?)-(?!inch\b)(.+)$/i.exec(stem);
  const scene = (fastlane ? fastlane[2] : stem).normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_]+/g, '-').replace(/^[-_]+|-+$/g, '').slice(0, 64);
  return { ...(isValidSceneName(scene) ? { scene } : {}), ...(fastlane ? { device: fastlane[1] } : {}) };
}
