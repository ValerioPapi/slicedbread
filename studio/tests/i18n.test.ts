// Interface translations: every phrase written inside t('…') or tk('…') has an
// Italian and a Spanish translation, with the same placeholders.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DICTIONARY, placeholders, t } from '../shared/i18n.ts';

const root = path.resolve(import.meta.dirname, '..');
const sources = [
  ...fs.readdirSync(path.join(root, 'src')).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join('src', f)),
  ...fs.readdirSync(path.join(root, 'shared')).filter((f) => /\.ts$/.test(f)).map((f) => path.join('shared', f)),
  // The service answers in English; the editor translates its fixed errors (tk).
  ...fs.readdirSync(path.join(root, 'server')).filter((f) => /\.ts$/.test(f)).map((f) => path.join('server', f)),
];

function unescape(raw: string): string {
  return raw.replace(/\\(n|t|'|"|`|\\)/g, (_, c: string) => ({ n: '\n', t: '\t' } as Record<string, string>)[c] ?? c);
}

/** Phrases passed as fixed text to t(), tk() and msg(). */
export function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  const call = /\b(?:t|tk|msg)\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\$])*)`)/g;
  for (const file of sources) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of src.matchAll(call)) {
      const key = unescape(m[1] ?? m[2] ?? m[3] ?? '');
      if (!keys.has(key)) keys.set(key, file);
    }
  }
  return keys;
}

test('every interface phrase has Italian and Spanish', () => {
  const missing = [...usedKeys()].filter(([key]) => !DICTIONARY[key]).map(([key, file]) => `${file}: ${key}`);
  assert.deepEqual(missing, []);
});

test('translations have the same placeholders and are not empty', () => {
  const bad: string[] = [];
  for (const [key, [it, es]] of Object.entries(DICTIONARY)) {
    const want = placeholders(key).join(',');
    if (!it.trim() || !es.trim()) bad.push(`empty: ${key}`);
    if (placeholders(it).join(',') !== want) bad.push(`it: ${key}`);
    if (placeholders(es).join(',') !== want) bad.push(`es: ${key}`);
  }
  assert.deepEqual(bad, []);
});

test('t replaces the placeholders and formats numbers by language', () => {
  assert.equal(t('Test {n} of {name}', { n: 2.5, name: 'x' }, 'en'), 'Test 2.5 of x');
  assert.equal(t('Test {n} of {name}', { n: 2.5, name: 'x' }, 'it'), 'Test 2,5 of x');
  assert.equal(t('Phrase without a translation', undefined, 'it'), 'Phrase without a translation');
});

test('a phrase appears in only one dictionary', async () => {
  const dir = path.join(root, 'shared', 'locales');
  const seen = new Map<string, string>();
  const twice: string[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    const part = (await import(path.join(dir, file))).default as Record<string, unknown>;
    for (const key of Object.keys(part)) {
      if (seen.has(key)) twice.push(`${key} (${seen.get(key)}, ${file})`);
      else seen.set(key, file);
    }
  }
  assert.deepEqual(twice, []);
});

test('the context after @@ is not shown in English', () => {
  assert.equal(t('Light@@weight', undefined, 'en'), 'Light');
  assert.equal(t('Light@@weight', undefined, 'it'), 'Leggero');
  assert.equal(t('Light', undefined, 'it'), 'Chiaro');
});

test('names that come from the data are translated, except proper names', async () => {
  const { SHAPES } = await import('../shared/shapes.ts');
  const { GRAPHICS } = await import('../shared/graphics.ts');
  const { ICONS } = await import('../shared/icons.ts');
  const { FORMATS, KNOWN_LOCALES, SYSTEM_FONTS, WATCH_BANDS, WATCH_FINISHES, WATCH_MODELS } = await import('../shared/model.ts');
  const { BLANK_TEMPLATE, TEMPLATES } = await import('../shared/template.ts');
  const labels = [
    ...SHAPES.flatMap((s) => [s.name, s.points?.label, s.amount?.label, s.sweep?.label]),
    ...GRAPHICS.map((g) => g.name),
    ...ICONS.map((i) => i.name),
    ...Object.values(FORMATS).map((f) => f.label),
    ...KNOWN_LOCALES.map((l) => l.name),
    ...SYSTEM_FONTS.map((f) => f.label),
    ...WATCH_BANDS.map((b) => b.label),
    ...Object.values(WATCH_FINISHES).flat().map((f) => f.label),
    ...Object.values(WATCH_MODELS).map((m) => m.label),
    ...[BLANK_TEMPLATE, ...TEMPLATES].flatMap((tpl) => [tpl.name, tpl.description]),
  ].filter((l): l is string => !!l);
  // Brands, fonts and Apple names stay the same in every language.
  const proper = new Set([
    ...SYSTEM_FONTS.map((f) => f.label).filter((l) => l !== 'SF Pro (system)'),
    ...Object.values(WATCH_MODELS).map((m) => m.label),
    'Sport', 'Sport Loop', 'Alpine Loop', 'Trail Loop', 'Ocean', 'Jet Black', 'iPad 13″',
  ]);
  const missing = [...new Set(labels)].filter((l) => !proper.has(l) && !DICTIONARY[l]);
  assert.deepEqual(missing, []);
});

test('image and layer names of the built-in templates have Italian and Spanish', async () => {
  const { BLANK_TEMPLATE, TEMPLATES, createProject } = await import('../shared/template.ts');
  const untranslated: string[] = [];
  for (const tpl of [BLANK_TEMPLATE, ...TEMPLATES]) {
    const p = createProject('x', 'x', { template: tpl.id, sourceLocale: 'en-US', locales: ['it'] });
    for (const name of [...p.frames.map((f) => f.name), ...p.elements.map((e) => e.name)]) {
      // "Widget" and "Card" are spelled the same in English: what matters is that the key exists.
      const base = name.replace(/ \d+$/, '');
      if (!DICTIONARY[`${base}@@name`] && !DICTIONARY[base]) untranslated.push(`${tpl.id}: ${name}`);
    }
  }
  assert.deepEqual([...new Set(untranslated)], []);
});

test('a project created from the editor in Italian has Italian names, one from agents has English names', async () => {
  const { createProject, templateName } = await import('../shared/template.ts');
  assert.equal(templateName('Tile 3', 'it'), 'Tessera 3');
  assert.equal(templateName('Rank', 'es'), 'Puesto');
  assert.equal(templateName('My own name 2', 'it'), 'My own name 2');
  const it = createProject('x', 'x', { template: 'lagoon', lang: 'it' });
  const en = createProject('x', 'x', { template: 'lagoon' });
  assert.ok(it.frames.every((f, i) => f.name !== en.frames[i].name), it.frames.map((f) => f.name).join(', '));
  assert.ok(it.elements.some((e) => e.name.startsWith('Telefono')));
  assert.ok(en.elements.some((e) => e.name.startsWith('Phone')));
  assert.ok(![...en.frames, ...en.elements].some((x) => x.name.includes('@@')));
  // Names only: positions, texts and captures stay the same.
  assert.deepEqual(en.elements.map(({ name: _, ...rest }) => rest), it.elements.map(({ name: _, ...rest }) => rest));
  assert.deepEqual(en.texts, it.texts);
});

test('former template ids still work', async () => {
  const { createProject, isTemplate } = await import('../shared/template.ts');
  const former = ['notturno', 'laguna', 'rubino', 'pomodoro', 'carta', 'bosco', 'nuvola', 'ghiaccio', 'brace', 'velluto', 'girasole', 'prospettiva', 'vuoto'];
  assert.deepEqual(former.filter((id) => !isTemplate(id)), []);
  assert.deepEqual(createProject('x', 'x', { template: 'bosco' }), createProject('x', 'x', { template: 'forest' }));
  assert.ok(!isTemplate('constructor'));
});
