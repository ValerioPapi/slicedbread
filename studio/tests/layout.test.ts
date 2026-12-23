import assert from 'node:assert/strict';
import test from 'node:test';
import { alignBlockOps, alignOps, boundsOf, copyOps, distributeOps, expandGroups, frameBox, frameIndexOf, snapshotItems, unionBounds } from '../shared/layout.ts';
import { FORMATS, frameX, type Element, type Project, type ShapeElement } from '../shared/model.ts';
import { applyOps, type Op } from '../shared/ops.ts';
import { testProject } from './fixture.ts';

const W = FORMATS['iphone-6.9'].width;
const base = (): Project => testProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it'] });
const box = (id: string, x: number, y: number, w = 100, h = 100, extra: Partial<ShapeElement> = {}): ShapeElement => ({
  id, name: id, type: 'shape', x, y, w, h, rotation: 0, opacity: 1, fill: { type: 'solid', color: '#ffffff' }, radius: 0, ...extra,
});
const withBoxes = (...els: Element[]): Project => applyOps(base(), els.map((element) => ({ op: 'element.add', element }) as Op)).project;
const byId = (p: Project, id: string) => p.elements.find((e) => e.id === id)!;

test('bounds take rotation into account', () => {
  const b = boundsOf({ x: 0, y: 0, w: 200, h: 100, rotation: 90 });
  assert.deepEqual([Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)], [50, -50, 100, 200]);
  assert.deepEqual(unionBounds([box('a', 10, 20), box('b', 300, 5, 50, 50)]), { x: 10, y: 5, w: 340, h: 115 });
});

test('align to selection: every element goes to the common edge, locked ones stay', () => {
  const els = [box('a', 100, 100), box('b', 400, 300, 200, 50), box('c', 250, 600, 60, 60, { locked: true })];
  const p = applyOps(withBoxes(...els), alignOps(els, 'left', unionBounds(els))).project;
  assert.deepEqual([byId(p, 'a').x, byId(p, 'b').x, byId(p, 'c').x], [100, 100, 250]);
  const q = applyOps(withBoxes(...els), alignOps(els, 'centerY', unionBounds(els))).project;
  assert.equal(byId(q, 'a').y + 50, byId(q, 'b').y + 25);
});

test('align to image: the block moves as a whole and stays in its image', () => {
  const p0 = base();
  const fx = frameX(p0, 1);
  const els = [box('a', fx + 100, 100), box('b', fx + 400, 300, 200, 50)];
  const p = withBoxes(...els);
  const target = frameBox(p, frameIndexOf(p, unionBounds(els)));
  assert.equal(target.x, fx);
  const q = applyOps(p, alignBlockOps(els, 'centerX', target)).project;
  const u = unionBounds([byId(q, 'a'), byId(q, 'b')]);
  assert.equal(Math.round(u.x + u.w / 2), Math.round(fx + W / 2));
  assert.equal(byId(q, 'b').x - byId(q, 'a').x, 300);
});

test('distribute keeps the ends still and evens out the gaps', () => {
  const els = [box('a', 0, 0, 100), box('b', 130, 0, 50), box('c', 500, 0, 100), box('d', 900, 0, 100)];
  const p = applyOps(withBoxes(...els), distributeOps(els, 'x')).project;
  const xs = ['a', 'b', 'c', 'd'].map((id) => byId(p, id));
  assert.deepEqual([xs[0].x, xs[3].x], [0, 900]);
  const gaps = xs.slice(1).map((e, i) => e.x - (xs[i].x + xs[i].w));
  assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 1, `gaps ${gaps}`);
  assert.deepEqual(distributeOps(els.slice(0, 2), 'x'), []);
});

test('groups are selected together and removed with a null field', () => {
  let p = withBoxes(box('a', 0, 0), box('b', 200, 0), box('c', 400, 0));
  p = applyOps(p, ['a', 'c'].map((id) => ({ op: 'element.update', id, patch: { group: 'g1' } }) as Op)).project;
  assert.deepEqual(expandGroups(p, ['a']), ['a', 'c']);
  assert.deepEqual(expandGroups(p, ['b']), ['b']);
  const r = applyOps(p, [{ op: 'element.update', id: 'a', patch: { group: null } }]);
  assert.equal('group' in byId(r.project, 'a'), false);
  assert.equal(byId(applyOps(r.project, r.inverse).project, 'a').group, 'g1');
});

test('copies have new ids, their own group and texts in every language', () => {
  let p = base();
  p = applyOps(p, [{ op: 'element.update', id: 'title_1', patch: { group: 'g1' } }, { op: 'element.update', id: 'phone_list', patch: { group: 'g1' } }]).project;
  const items = snapshotItems(p, ['title_1', 'phone_list']);
  const step = W + p.cropGap;
  const { ops, ids } = copyOps(p, items, step, 0, false);
  const q = applyOps(p, ops).project;
  assert.equal(q.elements.length, p.elements.length + 2);
  const copies = ids.map((id) => byId(q, id));
  assert.equal(new Set(copies.map((c) => c.group)).size, 1);
  assert.notEqual(copies[0].group, 'g1');
  const title = copies.find((c) => c.type === 'text')!;
  assert.equal(title.x, byId(p, 'title_1').x + step);
  for (const l of q.locales) assert.equal(q.texts[l][title.id], p.texts[l].title_1);
  // In a project without that capture the device falls back to the first one available.
  const other = { ...testProject('o', 'Other', { sourceLocale: 'it', locales: [] }), scenes: ['only'] };
  const pasted = copyOps(other, items, 0, 0, false);
  const phone = pasted.ops.map((o) => (o.op === 'element.add' ? o.element : null)).find((e) => e?.type === 'device')!;
  assert.equal((phone as { scene: string }).scene, 'only');
});
