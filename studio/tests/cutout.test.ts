import assert from 'node:assert/strict';
import test from 'node:test';
import { staticChecks } from '../shared/checks.ts';
import { cutoutBox, cutoutSource, liftCutout, parseAnchors, pointOnDevice } from '../shared/cutout.ts';
import type { CutoutElement, DeviceElement, Project } from '../shared/model.ts';
import { applyOp, applyOps, type Op } from '../shared/ops.ts';
import { resolveElement, resolveForLocale, routeOps } from '../shared/resolve.ts';
import { createProject } from '../shared/template.ts';

const cap = (sha: string, anchors?: Record<string, { x: number; y: number; w: number; h: number }>) => ({ file: 'x.png', width: 1320, height: 2868, sha, updatedAt: '', ...(anchors ? { anchors } : {}) });

/** Empty project with a phone on the "list" capture and "card" anchors that differ by language. */
function setup(): Project {
  let p = createProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it', 'de-DE'], template: 'blank' });
  const ops: Op[] = [
    { op: 'scene.add', scene: 'list' },
    { op: 'capture.set', locale: 'en-US', scene: 'list', info: cap('a', { card: { x: 0.05, y: 0.3, w: 0.9, h: 0.1 } }) },
    { op: 'capture.set', locale: 'it', scene: 'list', info: cap('b', { card: { x: 0.05, y: 0.35, w: 0.9, h: 0.15 } }) },
    // In German the capture does not have the anchor.
    { op: 'capture.set', locale: 'de-DE', scene: 'list', info: cap('c') },
    {
      op: 'element.add',
      element: { id: 'phone', name: 'Phone', type: 'device', scene: 'list', bezel: 'black', shadow: true, x: 200, y: 600, w: 900, h: 1, rotation: 0, opacity: 1 } as DeviceElement,
    },
  ];
  p = applyOps(p, ops).project;
  return p;
}

const cutout = (patch: Partial<CutoutElement> = {}): CutoutElement => ({
  id: 'cut', name: 'Piece', type: 'cutout', scene: 'list', sx: 0.05, sy: 0.3, sw: 0.9, sh: 0.1, anchor: 'card', radius: 20,
  x: 100, y: 1000, w: 1000, h: 1, rotation: 0, opacity: 1, ...patch,
});

test('anchors are read in points with the screen space, or in fractions', () => {
  const r = parseAnchors({ space: { width: 440, height: 956 }, anchors: { 'trail.row.lakes': { x: 22, y: 239, width: 396, height: 95.6 }, 'bad name!': { x: 0, y: 0, w: 1, h: 1 } } });
  assert.deepEqual(Object.keys(r.anchors), ['trail.row.lakes']);
  assert.equal(r.anchors['trail.row.lakes'].x, 0.05);
  assert.equal(r.anchors['trail.row.lakes'].h, 0.1);
  assert.deepEqual(r.skipped, ['bad name!']);
  // Fractions without "space"; a value in points without space is discarded instead of being taken as valid.
  const f = parseAnchors({ a: { x: 0.1, y: 0.2, w: 0.5, h: 0.1 }, b: { x: 22, y: 239, w: 396, h: 95 } });
  assert.deepEqual(Object.keys(f.anchors), ['a']);
  assert.deepEqual(f.skipped, ['b']);
});

test('a cutout with an anchor follows the card in every language and grows around its center', () => {
  const p = applyOp(setup(), { op: 'element.add', element: cutout() }).project;
  const el = p.elements.find((e) => e.id === 'cut') as CutoutElement;
  // Height saved from the proportions of the piece in the source language: 0.1×2868 / 0.9×1320 × 1000.
  assert.equal(Math.round(el.h), Math.round((0.1 * 2868) / (0.9 * 1320) * 1000));
  assert.deepEqual(cutoutSource(p, el, 'it').rect, { x: 0.05, y: 0.35, w: 0.9, h: 0.15 });
  const en = cutoutBox(p, el, 'en-US');
  const it = cutoutBox(p, el, 'it');
  assert.ok(it.h > en.h * 1.4);
  assert.equal(Math.round(it.y + it.h / 2), Math.round(en.y + en.h / 2));
  // In German the anchor is missing: the saved box is used and the checks say so.
  assert.equal(cutoutSource(p, el, 'de-DE').anchorMissing, true);
  const issues = staticChecks(p);
  assert.ok(issues.some((i) => i.code === 'anchor-missing' && i.locale === 'de-DE'));
  assert.ok(!issues.some((i) => i.code === 'anchor-missing' && i.locale === 'it'));
});

test('a capture used by a cutout cannot be removed from the list', () => {
  const p = applyOp(setup(), { op: 'element.add', element: cutout() }).project;
  assert.throws(() => applyOp(applyOp(p, { op: 'element.remove', id: 'phone' }).project, { op: 'scene.remove', scene: 'list' }), /is used by an element/);
});

test('a cutout across two images is reported, unless it is on purpose', () => {
  const p = applyOp(setup(), { op: 'element.add', element: cutout({ x: 1100, w: 500 }) }).project;
  assert.ok(staticChecks(p).some((i) => i.code === 'cutout-split'));
  const ok = applyOp(p, { op: 'element.update', id: 'cut', patch: { allowSplit: true } }).project;
  assert.ok(!staticChecks(ok).some((i) => i.code === 'cutout-split'));
});

test('lifting from the phone puts the piece over its spot on the screen, also when tilted', () => {
  for (const tilt of [{}, { rotation: 12 }, { tiltY: 25, tiltX: 8 }]) {
    let p = setup();
    p = applyOp(p, { op: 'element.update', id: 'phone', patch: tilt }).project;
    const phone = p.elements.find((e) => e.id === 'phone') as DeviceElement;
    const el = liftCutout(p, phone, { anchor: 'card' }, { scale: 1 });
    const [cx, cy] = pointOnDevice(p, phone, 0.5, 0.35);
    assert.ok(Math.abs(el.x + el.w / 2 - cx) <= 1, `center x with ${JSON.stringify(tilt)}`);
    assert.ok(Math.abs(el.y + el.h / 2 - cy) <= 1, `center y with ${JSON.stringify(tilt)}`);
    assert.equal(el.rotation, phone.rotation);
    assert.equal(el.tiltY ?? 0, phone.tiltY ?? 0);
    // Without tilt the width is the one of the piece on the screen.
    if (!('tiltY' in tilt) && !('rotation' in tilt)) {
      // Computed by hand on the flat drawing: frame 3.8% per side, screen with the proportions of the format.
      const screenW = 900 / (1 + 2 * 0.038);
      const bezel = screenW * 0.038;
      const screenH = (screenW * 2868) / 1320;
      assert.ok(Math.abs(el.w - 0.9 * screenW) <= 1);
      assert.ok(Math.abs(el.x + el.w / 2 - (200 + bezel + 0.5 * screenW)) <= 1);
      assert.ok(Math.abs(el.y + el.h / 2 - (600 + bezel + 0.35 * screenH)) <= 1);
    }
    const added = applyOp(p, { op: 'element.add', element: el }).project;
    assert.ok(added.elements.some((e) => e.id === el.id));
  }
  assert.throws(() => liftCutout(setup(), setup().elements[0] as DeviceElement, { anchor: 'none' }), /has no anchor/);
});

test('the anchors of a capture can be added, removed and undone', () => {
  const p = setup();
  const r = applyOp(p, { op: 'capture.anchors', locale: 'it', scene: 'list', anchors: { btn: { x: 0.1, y: 0.8, w: 0.8, h: 0.06 } }, merge: true });
  assert.deepEqual(Object.keys(r.project.captures.it.list.anchors!).sort(), ['btn', 'card']);
  const back = applyOps(r.project, r.inverse).project;
  assert.deepEqual(back.captures.it.list, p.captures.it.list);
  const removed = applyOp(r.project, { op: 'capture.anchors', locale: 'it', scene: 'list', anchors: { card: null, btn: null }, merge: true }).project;
  assert.equal(removed.captures.it.list.anchors, undefined);
});

test('tweaks per language move an element only in that language', () => {
  let p = setup();
  const before = p.elements.find((e) => e.id === 'phone')!;
  // From the editor in Italian with "This language only": a move of 40 to the right.
  const ops = routeOps(p, 'it', true, [{ op: 'element.update', id: 'phone', patch: { x: before.x + 40 } }]);
  assert.deepEqual(ops, [{ op: 'layout.set', locale: 'it', id: 'phone', patch: { dx: 40 } }]);
  const r = applyOps(p, ops);
  p = r.project;
  assert.equal(resolveElement(p, p.elements[0], 'it').x, before.x + 40);
  assert.equal(resolveElement(p, p.elements[0], 'en-US').x, before.x);
  assert.equal(p.elements[0].x, before.x);
  // Without "This language only" but with an existing tweak, the new move stays local.
  const more = routeOps(p, 'it', false, [{ op: 'element.update', id: 'phone', patch: { y: before.y + 10, shadow: false } }]);
  assert.deepEqual(more, [
    { op: 'element.update', id: 'phone', patch: { shadow: false } },
    { op: 'layout.set', locale: 'it', id: 'phone', patch: { dy: 10 } },
  ]);
  // In German, without tweaks, the move changes the shared layout.
  assert.deepEqual(routeOps(p, 'de-DE', false, [{ op: 'element.update', id: 'phone', patch: { x: before.x + 5 } }]), [
    { op: 'element.update', id: 'phone', patch: { x: before.x + 5 } },
  ]);
  // Undo removes the tweak; removing the element removes its tweaks and undo puts them back.
  assert.equal(applyOps(p, r.inverse).project.localeLayout, undefined);
  const gone = applyOp(p, { op: 'element.remove', id: 'phone' });
  assert.equal(gone.project.localeLayout, undefined);
  assert.deepEqual(applyOps(gone.project, gone.inverse).project.localeLayout, p.localeLayout);
  // The width tweak grows around the center and the resolved view stays stable.
  const wide = applyOp(p, { op: 'layout.set', locale: 'it', id: 'phone', patch: { w: 1000 } }).project;
  const v = resolveElement(wide, wide.elements[0], 'it');
  assert.equal(v.w, 1000);
  assert.equal(Math.round(v.x + v.w / 2), Math.round(before.x + 40 + before.w / 2));
  assert.equal(resolveForLocale(wide, 'it').localeLayout, undefined);
  assert.throws(() => applyOp(p, { op: 'layout.set', locale: 'en-US', id: 'phone', patch: { dx: 1 } }), /source language/);
});

test('resizing in a language with a tweak keeps the opposite side still', () => {
  let p = setup();
  p = applyOp(p, { op: 'layout.set', locale: 'it', id: 'phone', patch: { dx: 30 } }).project;
  const view = resolveElement(p, p.elements[0], 'it');
  // Right handle: x stays, w grows by 100.
  const ops = routeOps(p, 'it', false, [{ op: 'element.update', id: 'phone', patch: { x: view.x, w: view.w + 100 } }]);
  const after = resolveElement(applyOps(p, ops).project, applyOps(p, ops).project.elements[0], 'it');
  assert.equal(Math.round(after.x), Math.round(view.x));
  assert.equal(Math.round(after.w), Math.round(view.w + 100));
});
