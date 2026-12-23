import assert from 'node:assert/strict';
import test from 'node:test';
import { backgroundScale, backgroundTarget, coversTarget, fitBackground, newBackgroundImage } from '../shared/background.ts';
import { staticChecks } from '../shared/checks.ts';
import { FORMATS, canvasSize, type BackgroundImage, type Project } from '../shared/model.ts';
import { OpError, applyOp, applyOps, type Op } from '../shared/ops.ts';
import { imageSize } from '../server/store.ts';
import { testProject } from './fixture.ts';

const F = FORMATS['iphone-6.9'];
const base = (): Project => testProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it'] });
const setBg = (p: Project, bg: Partial<BackgroundImage> | null) => applyOp(p, { op: 'project.update', patch: { backgroundImage: bg } });
const wide = (p: Project) => newBackgroundImage(p, 'assets/photo-a1b2c3.jpg', { width: 4000, height: 1500 });
const tall = (p: Project) => newBackgroundImage(p, 'assets/photo-a1b2c3.jpg', { width: 1500, height: 4000 });

test('a landscape photo fills the whole composition, a portrait one every screenshot', () => {
  const p = base();
  const a = wide(p);
  assert.equal(a.repeat, false);
  assert.ok(coversTarget(a, backgroundTarget(p, false)));
  // File proportions kept: no distortion.
  assert.ok(Math.abs(a.w / a.h - 4000 / 1500) < 0.002);
  const b = tall(p);
  assert.equal(b.repeat, true);
  assert.ok(coversTarget(b, { x: 0, y: 0, w: F.width, h: F.height }));
  assert.ok(b.w < canvasSize(p).width);
});

test('"fit" shows the whole image inside the box, centered', () => {
  const t = { x: 0, y: 0, w: 1000, h: 500 };
  const r = fitBackground({ width: 400, height: 400 }, t, 'contain');
  assert.deepEqual(r, { x: 250, y: 0, w: 500, h: 500 });
  assert.deepEqual(fitBackground({ width: 400, height: 400 }, t, 'cover'), { x: 0, y: -250, w: 1000, h: 1000 });
});

test('the background is set, changed with partial fields, removed; every step has its inverse', () => {
  const p = base();
  const full = wide(p);
  const r1 = setBg(p, full);
  assert.deepEqual(r1.project.backgroundImage, full);
  const r2 = setBg(r1.project, { x: full.x + 40, opacity: 0.5 });
  assert.equal(r2.project.backgroundImage!.x, full.x + 40);
  assert.equal(r2.project.backgroundImage!.opacity, 0.5);
  assert.equal(r2.project.backgroundImage!.w, full.w);
  assert.deepEqual(applyOps(r2.project, r2.inverse).project.backgroundImage, full);
  const r3 = setBg(r2.project, null);
  assert.equal(r3.project.backgroundImage, undefined);
  assert.deepEqual(applyOps(r3.project, r3.inverse).project, r2.project);
  assert.deepEqual(applyOps(r1.project, r1.inverse).project, p);
  // The background is not an element: the layers stay the same.
  assert.deepEqual(r1.project.elements, p.elements);
});

test('invalid values are rejected', () => {
  const p = base();
  const full = wide(p);
  assert.throws(() => setBg(p, { x: 10 }), OpError);
  assert.throws(() => setBg(p, { ...full, file: '../outside.png' }), OpError);
  assert.throws(() => setBg(p, { ...full, file: 'captures/it/list.png' }), OpError);
  assert.throws(() => setBg(p, { ...full, w: 0 }), OpError);
  assert.throws(() => setBg(p, { ...full, bogus: 1 } as never), OpError);
  assert.equal(setBg(p, { ...full, opacity: 4 }).project.backgroundImage!.opacity, 1);
});

test('a background that filled the composition still fills it after one more image, and undo restores it exactly', () => {
  const p = setBg(base(), wide(base())).project;
  const ops: Op[] = [
    { op: 'frame.add', frame: { id: 'f9', name: 'New' } },
    { op: 'project.update', patch: { cropGap: 300 } },
  ];
  let cur = p;
  for (const op of ops) {
    const r = applyOp(cur, op);
    const bg = r.project.backgroundImage!;
    assert.ok(coversTarget(bg, backgroundTarget(r.project, false)), `${op.op}: the background no longer covers it`);
    assert.ok(Math.abs(bg.w / bg.h - cur.backgroundImage!.w / cur.backgroundImage!.h) < 0.002, 'proportions changed');
    assert.deepEqual(applyOps(r.project, r.inverse).project, cur, `${op.op}: undo does not restore the previous state`);
    cur = r.project;
  }
});

test('a smaller background placed by hand is not touched by structure changes', () => {
  const start = base();
  const small = { ...wide(start), x: 100, y: 200, w: 800, h: 300 };
  const p = setBg(start, small).project;
  const r = applyOp(p, { op: 'frame.add', frame: { id: 'f9', name: 'New' } });
  assert.deepEqual(r.project.backgroundImage, small);
});

test('switching from "all" to "each image" without sizes fills the new box', () => {
  const p = setBg(base(), wide(base())).project;
  const r = setBg(p, { repeat: true });
  const bg = r.project.backgroundImage!;
  assert.equal(bg.repeat, true);
  assert.ok(coversTarget(bg, backgroundTarget(r.project, true)));
  assert.ok(bg.h === F.height || bg.w === F.width);
  assert.deepEqual(applyOps(r.project, r.inverse).project, p);
  // When sizes are given, those are used.
  assert.equal(setBg(p, { repeat: true, x: 5, y: 6, w: 700, h: 262 }).project.backgroundImage!.x, 5);
});

test('a file too small for its enlargement gives a warning, not an error', () => {
  const start = base();
  const big = setBg(start, newBackgroundImage(start, 'assets/large-a1b2c3.jpg', { width: 8000, height: 3000 })).project;
  assert.ok(backgroundScale(big.backgroundImage!) < 1.5);
  assert.equal(staticChecks(big).filter((i) => i.code === 'background-soft').length, 0);
  const tiny = setBg(start, newBackgroundImage(start, 'assets/piccola-a1b2c3.png', { width: 600, height: 300 })).project;
  const issues = staticChecks(tiny).filter((i) => i.code === 'background-soft');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].severity, 'warning');
});

test('file sizes are read as a browser shows them', () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.writeUInt32BE(640, 16);
  png.writeUInt32BE(480, 20);
  assert.deepEqual(imageSize(png), { width: 640, height: 480 });

  const gif = Buffer.alloc(13);
  gif.write('GIF89a', 'latin1');
  gif.writeUInt16LE(320, 6);
  gif.writeUInt16LE(200, 8);
  assert.deepEqual(imageSize(gif), { width: 320, height: 200 });

  const sof = (w: number, h: number) => {
    const b = Buffer.alloc(19);
    b.writeUInt16BE(0xffc0, 0);
    b.writeUInt16BE(17, 2);
    b[4] = 8;
    b.writeUInt16BE(h, 5);
    b.writeUInt16BE(w, 7);
    return b;
  };
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), sof(4032, 3024), Buffer.alloc(8)]);
  assert.deepEqual(imageSize(jpeg), { width: 4032, height: 3024 });

  // Photo taken in portrait: EXIF orientation 6, the browser shows it rotated.
  const exif = Buffer.alloc(2 + 2 + 6 + 8 + 2 + 12 + 4);
  exif.writeUInt16BE(0xffe1, 0);
  exif.writeUInt16BE(exif.length - 2, 2);
  exif.write('Exif\0\0', 4, 'latin1');
  exif.write('MM', 10, 'latin1');
  exif.writeUInt16BE(42, 12);
  exif.writeUInt32BE(8, 14);
  exif.writeUInt16BE(1, 18);
  exif.writeUInt16BE(0x0112, 20);
  exif.writeUInt16BE(3, 22);
  exif.writeUInt32BE(1, 24);
  exif.writeUInt16BE(6, 28);
  const rotated = Buffer.concat([Buffer.from([0xff, 0xd8]), exif, sof(4032, 3024), Buffer.alloc(8)]);
  assert.deepEqual(imageSize(rotated), { width: 3024, height: 4032 });

  assert.equal(imageSize(Buffer.from('not an image')), null);
});
