// Texts, cutouts and captures left over from the starting template, and captures
// imported from a folder: what an agent can forget without noticing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { captureMatrix, matchLocaleFolders, sceneFromFileName } from '../shared/captures.ts';
import { staticChecks, type Issue } from '../shared/checks.ts';
import type { Project } from '../shared/model.ts';
import { applyOps, type Op } from '../shared/ops.ts';
import { applyAccepted } from '../shared/quality.ts';
import { CLAIMS } from '../shared/template-gallery.ts';
import { TEMPLATES, createProject, projectFromTemplate, templateFromProject } from '../shared/template.ts';

const cap = (sha: string) => ({ file: 'x.png', width: 1320, height: 2868, sha, updatedAt: '' });
function withCaptures(p: Project, sha: (locale: string, scene: string) => string): Project {
  return applyOps(p, p.locales.flatMap((locale) => p.scenes.map((scene): Op => ({ op: 'capture.set', locale, scene, info: cap(sha(locale, scene)) })))).project;
}
const issues = (p: Project) => applyAccepted(p, staticChecks(p));
const of = (list: Issue[], code: Issue['code']) => list.filter((i) => i.code === code);

test('an invented figure from the template blocks the export until it changes', () => {
  const p = createProject('x', 'x', { template: 'nocturne', locales: ['it'] });
  const found = of(issues(p), 'text-placeholder');
  assert.ok(found.length > 0 && found.every((i) => i.severity === 'error'));
  assert.ok(found.some((i) => i.elementId === 'title_2' && i.locale === 'it'));
  const edited = applyOps(p, [
    { op: 'text.set', id: 'title_2', locale: 'en-US', text: 'Plan together' },
    { op: 'text.set', id: 'title_2', locale: 'it', text: 'Organizzatevi insieme' },
  ]).project;
  assert.ok(!of(issues(edited), 'text-placeholder').some((i) => i.elementId === 'title_2'));
  // The figure is still recognized in a copy of the element, with another id.
  const el = structuredClone(p.elements.find((e) => e.id === 'tag_1')!);
  const copied = applyOps(p, [{ op: 'element.add', element: { ...el, id: 'copia' }, texts: { 'en-US': p.texts['en-US'].tag_1, it: p.texts.it.tag_1 } }]).project;
  assert.ok(of(issues(copied), 'text-placeholder').some((i) => i.elementId === 'copia'));
});

test('a true figure equal to the template’s can be confirmed', () => {
  const p = createProject('x', 'x', { template: 'nocturne' });
  const ok = applyOps(p, [{ op: 'project.update', patch: { acceptedIssues: ['text-placeholder:tag_1:en-US'] } }]).project;
  assert.ok(!of(issues(ok), 'text-placeholder').some((i) => i.elementId === 'tag_1'));
  assert.ok(of(issues(ok), 'text-placeholder').some((i) => i.elementId === 'title_2'));
});

test('every invented figure is a template text and none promises real reviews', () => {
  for (const tpl of TEMPLATES) {
    const p = createProject('x', 'x', { template: tpl.id, locales: ['it'] });
    for (const id of CLAIMS[tpl.id] ?? []) assert.ok(p.texts['en-US'][id], `${tpl.id}: ${id}`);
    const all = Object.values(p.texts).flatMap((t) => Object.values(t)).join('\n');
    assert.doesNotMatch(all, /App Store|Real review|Recensione vera/i, tpl.id);
  }
});

test('any other template text is only a warning, even if it stays in a single language', () => {
  const p = createProject('x', 'x', { template: 'perspective', locales: ['it'] });
  const first = of(issues(p), 'text-sample');
  assert.ok(first.length > 0 && first.every((i) => i.severity === 'warning' && i.locale === 'en-US'));
  const half = applyOps(p, [{ op: 'text.set', id: 'title_1', locale: 'en-US', text: 'Never miss a class' }]).project;
  assert.deepEqual(of(issues(half), 'text-sample').filter((i) => i.elementId === 'title_1').map((i) => i.locale), ['it']);
});

test('short words and step numbers do not count as sample texts', () => {
  const p = createProject('x', 'x', { template: 'tomato' });
  assert.equal(p.texts['en-US'].sticker_2, 'FOR');
  assert.ok(!of(issues(p), 'text-sample').some((i) => i.elementId === 'sticker_2'));
});

test('cutouts still on the demo measurements are reported only with a capture', () => {
  const p = createProject('x', 'x', { template: 'tomato' });
  assert.equal(of(issues(p), 'cutout-sample').length, 0);
  const c = withCaptures(p, (l, s) => l + s);
  const before = of(issues(c), 'cutout-sample');
  assert.ok(before.length > 0);
  const id = before[0].elementId!;
  const moved = applyOps(c, [{ op: 'element.update', id, patch: { x: 5 } }]).project;
  assert.ok(of(issues(moved), 'cutout-sample').some((i) => i.elementId === id), 'moving it does not change the piece');
  const aimed = applyOps(c, [{ op: 'element.update', id, patch: { sy: 0.02, sh: 0.1 } }]).project;
  assert.ok(!of(issues(aimed), 'cutout-sample').some((i) => i.elementId === id));
});

test('a saved template remembers which texts are invented', () => {
  const p = createProject('x', 'x', { template: 'nocturne' });
  const again = projectFromTemplate(templateFromProject(p, 'm', 'M'), 'y', 'Y');
  assert.ok(of(issues(again), 'text-placeholder').length > 0);
});

test('an untranslated app: the same capture in two languages blocks, but can be confirmed', () => {
  const base = createProject('x', 'x', { template: 'perspective', locales: ['it', 'fr-FR'] });
  const p = withCaptures(base, (_, scene) => scene);
  assert.ok(of(issues(p), 'capture-duplicate').every((i) => i.severity === 'error'));
  assert.ok(of(issues(p), 'capture-duplicate').length >= 4);
  const ok = applyOps(p, [{ op: 'project.update', patch: { acceptedIssues: ['capture-duplicate'] } }]).project;
  assert.equal(of(issues(ok), 'capture-duplicate').length, 0);
  assert.ok(captureMatrix(ok).every((r) => r.cells.every((c) => c.status === 'ok')));
});

test('language folders: a regional variant never ends up in another one', () => {
  const m = (folders: string[], locales: string[]) => Object.fromEntries(matchLocaleFolders(folders, locales).map((r) => [r.folder, r.locale ?? null]));
  assert.deepEqual(m(['en-US'], ['en-GB']), { 'en-US': null });
  assert.deepEqual(m(['en-US', 'en-GB'], ['en-GB', 'en-US']), { 'en-US': 'en-US', 'en-GB': 'en-GB' });
  assert.deepEqual(m(['en', 'it-IT'], ['en-US', 'it']), { en: 'en-US', 'it-IT': 'it' });
  // "en" with two English variants is ambiguous; with one already covered by its own folder it goes to the other.
  assert.deepEqual(m(['en'], ['en-GB', 'en-US']), { en: null });
  assert.deepEqual(m(['en', 'en-GB'], ['en-GB', 'en-US']), { en: 'en-US', 'en-GB': 'en-GB' });
  // Two folders for the same language: the exact name wins.
  assert.deepEqual(m(['it-IT', 'it'], ['it']), { 'it-IT': null, it: 'it' });
  assert.deepEqual(m(['zh-Hant'], ['zh-Hans']), { 'zh-Hant': null });
});

test('fastlane names and names with spaces become valid scenes', () => {
  assert.deepEqual(sceneFromFileName('list.png'), { scene: 'list' });
  assert.deepEqual(sceneFromFileName('iPhone 17 Pro Max-01Login.png'), { scene: '01login', device: 'iPhone 17 Pro Max' });
  assert.deepEqual(sceneFromFileName('iPad Pro 13-inch (M4)-02 Home Screen.png'), { scene: '02-home-screen', device: 'iPad Pro 13-inch (M4)' });
  assert.deepEqual(sceneFromFileName('Main Screen.png'), { scene: 'main-screen' });
  assert.equal(sceneFromFileName('日本.png').scene, undefined);
});
