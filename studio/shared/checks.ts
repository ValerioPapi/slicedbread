// Checks before the export. The static ones only read the project; the ones on
// text use the measurements taken by the renderer (same component as the editor).

import { BACKGROUND_SOFT_SCALE, backgroundScale } from './background.ts';
import { cutoutSource } from './cutout.ts';
import { Params, tk } from './i18n.ts';
import { msg } from './messages.ts';
import { Project, canvasSize, formatOf, frameX, hasAccent, localeInfo, regionOf, usesCapture } from './model.ts';
import { resolveForLocale } from './resolve.ts';
import { layoutChecks } from './quality.ts';

export type Severity = 'error' | 'warning';

export interface Issue {
  severity: Severity;
  code:
    | 'capture-missing'
    | 'capture-size'
    | 'capture-locale'
    | 'capture-duplicate'
    | 'device-no-scene'
    | 'text-empty'
    | 'text-untranslated'
    | 'text-accent-open'
    | 'text-placeholder'
    | 'text-sample'
    | 'cutout-sample'
    | 'text-overflow'
    | 'text-split'
    | 'text-outside'
    | 'background-soft'
    | 'anchor-missing'
    | 'cutout-split'
    | 'text-small'
    | 'text-autofit'
    | 'text-over-screen'
    | 'text-overlap'
    | 'text-contrast'
    | 'headline-size'
    | 'export-size';
  /** The message in English: the one the service and the agents read. */
  message: string;
  /** Phrase with placeholders and values: the editor shows it in the interface language (issueText). */
  text?: string;
  params?: Params;
  /** "code:element:language": to accept a warning (Project.acceptedIssues). */
  key?: string;
  locale?: string;
  elementId?: string;
  scene?: string;
  frame?: number;
}

/** Measurement of a text in the renderer, in composition coordinates. */
export interface TextMeasure {
  elementId: string;
  /** The content exceeds its box. */
  overflow: boolean;
  /** Rectangles of the actual lines. */
  lines: { x: number; y: number; w: number; h: number }[];
  /** Font size actually used: with fitting it can be smaller than the one set. */
  fontSize?: number;
}

const NO_SCENE: Record<string, string> = {
  device: tk('The device "{element}" has no capture assigned.'),
  lens: tk('The lens "{element}" has no capture assigned.'),
  cutout: tk('The cutout "{element}" has no capture assigned.'),
};

function sameLanguage(a: string, b: string): boolean {
  return a.split('-')[0].toLowerCase() === b.split('-')[0].toLowerCase();
}

export function staticChecks(p: Project, locales: string[] = p.locales): Issue[] {
  const issues: Issue[] = [];
  const fmt = formatOf(p);
  const usedScenes = new Map<string, string>();
  const watchScenes = new Set<string>();
  for (const el of p.elements) {
    if (!usesCapture(el) || el.hidden) continue;
    if (!el.scene) {
      issues.push({ severity: 'error', code: 'device-no-scene', elementId: el.id, ...msg(NO_SCENE[el.type], { element: el.name }) });
    } else {
      if (!usedScenes.has(el.scene)) usedScenes.set(el.scene, el.id);
      if (el.type === 'device' && el.device === 'watch') watchScenes.add(el.scene);
    }
  }

  const bg = p.backgroundImage;
  if (bg && !bg.file.toLowerCase().endsWith('.svg')) {
    const scale = backgroundScale(bg);
    if (scale > BACKGROUND_SOFT_SCALE) {
      issues.push({
        severity: 'warning', code: 'background-soft',
        ...msg('The background image is enlarged {scale}× from the file ({width}×{height}): it may look blurry in the export. Use a file of at least {minWidth}×{minHeight} px.', {
          scale: Math.round(scale * 10) / 10, width: bg.width, height: bg.height, minWidth: Math.round(bg.w), minHeight: Math.round(bg.h),
        }),
      });
    }
  }

  const starter = p.starter;
  const claims = new Set(starter?.claims);
  const sampleCopy = new Set(starter?.copy);
  if (starter) {
    for (const el of p.elements) {
      if ((el.type !== 'cutout' && el.type !== 'lens') || el.hidden || !p.captures[p.sourceLocale]?.[el.scene]) continue;
      if (el.type === 'cutout' && el.anchor) continue;
      const from = starter.regions[el.id];
      if (!from || regionOf(el).some((v, i) => Math.abs(v - from[i]) > 0.002)) continue;
      issues.push({
        severity: 'warning', code: 'cutout-sample', elementId: el.id, scene: el.scene, locale: p.sourceLocale,
        ...msg('"{element}" still shows the area chosen for the template’s sample app: with your capture it may cut a card in half. Point it at a whole piece or tie it to an anchor.', { element: el.name }),
      });
    }
  }

  for (const locale of locales) {
    for (const [scene, elementId] of usedScenes) {
      const cap = p.captures[locale]?.[scene];
      if (!cap) {
        issues.push({ severity: 'error', code: 'capture-missing', locale, scene, elementId, ...msg('The capture "{scene}" is missing for {lang} ({code}).', { scene, lang: locale, code: locale }) });
        continue;
      }
      const ratio = cap.width / cap.height;
      const expected = fmt.width / fmt.height;
      if (watchScenes.has(scene)) {
        // Watch captures have their own proportions: it is enough that they come from a watch.
        if (ratio < 0.7 || ratio > 0.95) {
          issues.push({ severity: 'error', code: 'capture-size', locale, scene, elementId, ...msg('The capture {code}/{scene} is {width}×{height}: it doesn’t have the proportions of an Apple Watch screen.', { code: locale, scene, width: cap.width, height: cap.height }) });
        }
      } else if (Math.abs(ratio - expected) / expected > 0.01) {
        issues.push({
          severity: 'error', code: 'capture-size', locale, scene, elementId,
          ...msg('The capture {code}/{scene} is {width}×{height}: its proportions differ from the {formatWidth}×{formatHeight} format.', { code: locale, scene, width: cap.width, height: cap.height, formatWidth: fmt.width, formatHeight: fmt.height }),
        });
      } else if (cap.width !== fmt.width || cap.height !== fmt.height) {
        issues.push({
          severity: 'warning', code: 'capture-size', locale, scene, elementId,
          ...msg('The capture {code}/{scene} is {width}×{height} and the format is {formatWidth}×{formatHeight}: it will be rescaled.', { code: locale, scene, width: cap.width, height: cap.height, formatWidth: fmt.width, formatHeight: fmt.height }),
        });
      }
      if (cap.declaredLocale && !sameLanguage(cap.declaredLocale, locale)) {
        issues.push({
          severity: 'error', code: 'capture-locale', locale, scene, elementId,
          ...msg('The capture {code}/{scene} was taken in "{declared}": wrong language.', { code: locale, scene, declared: cap.declaredLocale }),
        });
      }
      for (const other of p.locales) {
        if (other === locale || sameLanguage(other, locale)) continue;
        const oc = p.captures[other]?.[scene];
        if (oc && oc.sha === cap.sha && p.locales.indexOf(other) < p.locales.indexOf(locale)) {
          issues.push({
            severity: 'error', code: 'capture-duplicate', locale, scene, elementId,
            ...msg('The capture {code}/{scene} is identical to the one for {other}: either it’s in the wrong language, or the app isn’t translated. In the second case, accept this issue.', { code: locale, scene, other }),
          });
        }
      }
    }

    const view = resolveForLocale(p, locale);
    for (const el of view.elements) {
      if (el.type !== 'cutout' || el.hidden || !el.scene) continue;
      if (el.anchor && cutoutSource(p, el, locale).anchorMissing) {
        issues.push({
          severity: 'warning', code: 'anchor-missing', locale, scene: el.scene, elementId: el.id,
          ...msg('The capture {code}/{scene} has no anchor "{anchor}": the cutout "{element}" shows the source language’s area, which may contain something else in {lang}. Add anchors to the capture or check it by eye.', { code: locale, scene: el.scene, anchor: el.anchor, element: el.name, lang: locale }),
        });
      }
      if (!el.allowSplit) {
        const cut = framesCrossed(p, el.x, el.x + el.w);
        if (cut) {
          issues.push({
            severity: 'warning', code: 'cutout-split', locale, elementId: el.id, frame: cut,
            ...msg('The cutout "{element}" in {lang} ({code}) is cut by the edge between images {left} and {right}: if that’s intended set allowSplit, otherwise move it.', { element: el.name, lang: locale, code: locale, left: cut, right: cut + 1 }),
          });
        }
      }
    }

    for (const el of view.elements) {
      if (el.type !== 'text' || el.hidden) continue;
      const text = p.texts[locale]?.[el.id] ?? '';
      if (!text.trim()) {
        issues.push({ severity: 'error', code: 'text-empty', locale, elementId: el.id, ...msg('The text "{element}" is empty in {lang} ({code}).', { element: el.name, lang: locale, code: locale }) });
      } else if (locale !== p.sourceLocale && !sameLanguage(locale, p.sourceLocale) && text === (p.texts[p.sourceLocale]?.[el.id] ?? '')) {
        issues.push({ severity: 'warning', code: 'text-untranslated', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) is the same as in the source language: needs translating?', { element: el.name, lang: locale, code: locale }) });
      }
      if (claims.has(text)) {
        issues.push({ severity: 'error', code: 'text-placeholder', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) is a made-up claim from the template: “{text}”. Write a true one or remove the element.', { element: el.name, lang: locale, code: locale, text: text.replace(/\s*\n\s*/g, ' ') }) });
      } else if (sampleCopy.has(text) && (locale === p.sourceLocale || !sampleCopy.has(p.texts[p.sourceLocale]?.[el.id] ?? ''))) {
        // If it is sample text in the source language too, saying it once is enough.
        issues.push({ severity: 'warning', code: 'text-sample', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) is still the template’s sample text: write one for your app.', { element: el.name, lang: locale, code: locale }) });
      }
      // The highlight between *asterisks* works within one line: an unclosed * stays as text.
      if (hasAccent(el) && text.split('\n').some((line) => (line.match(/\*/g) ?? []).length % 2 === 1)) {
        issues.push({ severity: 'warning', code: 'text-accent-open', locale, elementId: el.id, ...msg('In the text "{element}" in {lang} ({code}) a * isn’t closed on the same line and stays visible: accents work within one line, so close and reopen the asterisks at each line break.', { element: el.name, lang: locale, code: locale }) });
      }
    }
  }
  return issues;
}

/**
 * First edge between two images crossed by the horizontal range (counted from 1:
 * 1 = between the first and the second), 0 if none.
 */
export function framesCrossed(p: Project, left: number, right: number, tol = 2): number {
  const fmt = formatOf(p);
  for (let i = 0; i < p.frames.length; i++) {
    const fx = frameX(p, i);
    const fr = fx + fmt.width;
    if (right <= fx + tol || left >= fr - tol) continue;
    if (right > fr + tol && i < p.frames.length - 1) return i + 1;
  }
  return 0;
}

export function measureChecks(p: Project, locale: string, measures: TextMeasure[]): Issue[] {
  const issues: Issue[] = [];
  const fmt = formatOf(p);
  const canvas = canvasSize(p);
  const tol = 2;
  const view = resolveForLocale(p, locale);
  for (const m of measures) {
    const el = view.elements.find((e) => e.id === m.elementId);
    if (!el || el.type !== 'text' || el.hidden) continue;
    if (m.overflow) {
      issues.push({ severity: 'error', code: 'text-overflow', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) overflows its box: shorten or rephrase it.', { element: el.name, lang: locale, code: locale }) });
    }
    let split = false;
    let outside = false;
    for (const r of m.lines) {
      if (r.w < 1 || r.h < 1) continue;
      const left = r.x, right = r.x + r.w, top = r.y, bottom = r.y + r.h;
      if (top < -tol || bottom > canvas.height + tol) outside = true;
      let insideAny = false;
      for (let i = 0; i < p.frames.length; i++) {
        const fx = frameX(p, i);
        const fr = fx + fmt.width;
        if (right <= fx + tol || left >= fr - tol) continue;
        insideAny = true;
        if (left < fx - tol || right > fr + tol) split = true;
      }
      if (!insideAny) outside = true;
    }
    if (split && !el.allowSplit) {
      issues.push({ severity: 'error', code: 'text-split', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) is cut by the edge between two images.', { element: el.name, lang: locale, code: locale }) });
    }
    if (outside) {
      issues.push({ severity: 'error', code: 'text-outside', locale, elementId: el.id, ...msg('The text "{element}" in {lang} ({code}) partly falls outside the exported images.', { element: el.name, lang: locale, code: locale }) });
    }
  }
  issues.push(...layoutChecks(p, locale, measures));
  return issues;
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((i) => i.severity === 'error');
}
