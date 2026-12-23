import assert from 'node:assert/strict';
import test from 'node:test';
import { accentParts, fillCss, type Project } from '../shared/model.ts';
import { OpError, applyOp, applyOps, type Op } from '../shared/ops.ts';
import { SHAPES, shapePath, shapeRadius } from '../shared/shapes.ts';
import { staticChecks } from '../shared/checks.ts';
import { testProject } from './fixture.ts';

const base = (): Project => testProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it'] });
const shape = (extra: Record<string, unknown> = {}) => ({
  id: 's1', name: 'Shape', type: 'shape', x: 100, y: 100, w: 300, h: 200, rotation: 0, opacity: 1, fill: { type: 'solid', color: '#ffffff' }, radius: 12, ...extra,
});
const add = (p: Project, element: unknown): Project => applyOp(p, { op: 'element.add', element } as Op).project;
const el = (p: Project, id: string) => p.elements.find((e) => e.id === id) as unknown as Record<string, unknown>;

test('every shape gives a valid path at any size and parameter', () => {
  for (const info of SHAPES) {
    for (const [w, h] of [[300, 300], [900, 120], [8, 8], [40, 600]]) {
      for (const points of [undefined, info.points?.min, info.points?.max]) {
        for (const amount of [undefined, 0, 100]) {
          for (const sweep of [undefined, 5, 360]) {
            const path = shapePath({ shape: info.id, radius: 30, points, amount, sweep }, w, h);
            if (info.id === 'rect' || info.id === 'ellipse' || info.id === 'pill') {
              assert.equal(path, null);
              continue;
            }
            assert.ok(path && path.d.startsWith('M') && path.d.endsWith('Z'), `${info.id} ${w}×${h}`);
            assert.ok(!/NaN|Infinity|undefined/.test(path.d), `${info.id} ${w}×${h} p${points} a${amount} s${sweep}: ${path.d}`);
          }
        }
      }
    }
  }
  assert.equal(shapeRadius({ shape: 'pill', radius: 0 }, 300, 80), 40);
  assert.equal(shapeRadius({ ellipse: true, radius: 0 }, 300, 80), '50%');
  assert.equal(shapePath({ shape: 'ring', radius: 0 }, 200, 200)!.evenodd, true);
});

test('shapes: type, parameters and style are validated and can be undone', () => {
  const p = add(base(), shape());
  assert.throws(() => applyOp(p, { op: 'element.update', id: 's1', patch: { shape: 'heart' } }), OpError);
  const r = applyOps(p, [{ op: 'element.update', id: 's1', patch: { shape: 'star', points: 99, amount: 140, blur: 30, strokeWidth: 8, strokeColor: '#000000', dropShadow: { color: '#00000080', blur: 900, y: 20 } } }]);
  const s = el(r.project, 's1');
  assert.deepEqual([s.shape, s.points, s.amount, s.blur, s.strokeWidth], ['star', 40, 100, 30, 8]);
  assert.deepEqual(s.dropShadow, { color: '#00000080', blur: 600, y: 20 });
  // Zero and null remove the field: the file stays clean.
  const cleared = el(applyOp(r.project, { op: 'element.update', id: 's1', patch: { blur: 0, strokeWidth: 0, dropShadow: null, shape: null } }).project, 's1');
  for (const k of ['blur', 'strokeWidth', 'dropShadow', 'shape']) assert.equal(k in cleared, false, k);
  assert.deepEqual(el(applyOps(r.project, r.inverse).project, 's1'), el(p, 's1'));
  assert.throws(() => applyOp(p, { op: 'element.update', id: 's1', patch: { zoom: 2 } }), OpError);
});

test('radial fill and colors with transparency', () => {
  const fill = { type: 'radial', stops: [{ color: '#ffffff', pos: 0 }, { color: '#ffffff00', pos: 100 }] };
  const p = add(base(), shape({ fill }));
  assert.equal(fillCss((el(p, 's1') as { fill: never }).fill), 'radial-gradient(ellipse closest-side at 50% 50%, #ffffff 0%, #ffffff00 100%)');
  assert.throws(() => add(base(), shape({ fill: { type: 'radial', stops: [{ color: '#fff', pos: 0 }] } })), OpError);
});

test('accent: words between asterisks change only with a color', () => {
  assert.deepEqual(accentParts('All in *one list*', undefined), [{ text: 'All in *one list*', accent: false }]);
  assert.deepEqual(accentParts('All in *one list* today', '#ff0'), [{ text: 'All in ', accent: false }, { text: 'one list', accent: true }, { text: ' today', accent: false }]);
  assert.deepEqual(accentParts('5 * 3 = 15', '#ff0'), [{ text: '5 * 3 = 15', accent: false }]);
  const p = applyOp(base(), { op: 'element.update', id: 'title_1', patch: { accentColor: '#ffd60a' } }).project;
  assert.equal(el(p, 'title_1').accentColor, '#ffd60a');
  assert.equal('accentColor' in el(applyOp(p, { op: 'element.update', id: 'title_1', patch: { accentColor: null } }).project, 'title_1'), false);
});

test('lens: it uses a capture like the devices and its values have limits', () => {
  const lens = { id: 'l1', name: 'Lens', type: 'lens', scene: 'list', focusX: 1.4, focusY: -1, zoom: 40, radius: 20, shadow: true, x: 0, y: 0, w: 400, h: 400, rotation: 0, opacity: 1 };
  const p = add(base(), lens);
  const l = el(p, 'l1');
  assert.deepEqual([l.focusX, l.focusY, l.zoom], [1, 0, 12]);
  assert.throws(() => add(base(), { ...lens, scene: 'missing' }), OpError);
  // A capture used only by a magnifier cannot be removed.
  const solo = add(applyOp(base(), { op: 'scene.add', scene: 'solo' }).project, { ...lens, scene: 'solo' });
  assert.throws(() => applyOp(solo, { op: 'scene.remove', scene: 'solo' }), OpError);
  // Without a chosen capture the final export stops, as for a phone.
  const empty = applyOp(p, { op: 'element.update', id: 'l1', patch: { scene: '' } }).project;
  assert.ok(staticChecks(empty).some((i) => i.code === 'device-no-scene' && i.elementId === 'l1'));
});

test('template from a project: same composition, no captures, texts per language', async () => {
  const { projectFromTemplate, templateFromProject } = await import('../shared/template.ts');
  let p = testProject('app', 'App', { sourceLocale: 'en-US', locales: ['it'] });
  p = applyOps(p, [
    { op: 'capture.set', locale: 'it', scene: 'list', info: { file: 'captures/it/list.png', width: 1320, height: 2868, sha: 'a', updatedAt: '' } },
    { op: 'text.set', id: 'title_1', locale: 'it', text: 'Ciao' },
    { op: 'text.set', id: 'title_1', locale: 'en-US', text: 'Hello' },
  ]).project;
  const t = templateFromProject(p, 'template-app', 'Il mio');
  assert.equal(t.template, true);
  assert.deepEqual(t.captures, { 'en-US': {}, it: {} });
  assert.deepEqual(t.elements, p.elements);
  // New languages: same language, then same language of another country, then the template's source language.
  const n = projectFromTemplate(t, 'new', 'New', { sourceLocale: 'it', locales: ['en-GB', 'fr-FR'] });
  assert.equal('template' in n, false);
  assert.deepEqual(n.locales, ['it', 'en-GB', 'fr-FR']);
  assert.deepEqual([n.texts.it.title_1, n.texts['en-GB'].title_1, n.texts['fr-FR'].title_1], ['Ciao', 'Hello', 'Hello']);
  assert.equal(n.format, p.format);
  assert.deepEqual(n.elements, p.elements);
});
