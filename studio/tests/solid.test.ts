import assert from 'node:assert/strict';
import test from 'node:test';
import type { DeviceElement, Project } from '../shared/model.ts';
import { OpError, applyOp } from '../shared/ops.ts';
import {
  MAX_TILT, camera, edgeInset, edgeProfile, project, projectedQuad, roundedRectOutline, solidFaces, splitProfile, squircleOutline, type Material,
} from '../shared/solid.ts';
import { testProject } from './fixture.ts';

const metal: Material = { light: '#ffffff', base: '#888888', dark: '#000000', gloss: 0.5 };
const base = (): Project => testProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it'] });
const phone = (p: Project) => p.elements.find((e) => e.id === 'phone_list') as DeviceElement;

test('without tilt the projection leaves the front face where it is', () => {
  const cam = camera(1000, 2000);
  assert.deepEqual(projectedQuad(cam, 1000, 2000), [[0, 0], [1000, 0], [1000, 2000], [0, 2000]]);
  // What is behind shrinks towards the center.
  const [x, y] = project(cam, [0, 0, -100]);
  assert.ok(x > 0 && x < 20 && y > 0 && y < 40);
});

test('the projection follows the same rules as CSS perspective() rotateX() rotateY() rotateZ()', () => {
  // Values computed by hand from the CSS matrices for a 400×800 box (d = 2400).
  const cam = camera(400, 800, 0, 0, 30);
  const [x, y] = project(cam, [400, 0, 0]);
  // q = (200·cos30, -400, -200·sin30); k = d / (d - qz) = 2400 / 2500.
  assert.ok(Math.abs(x - (200 + 200 * Math.cos(Math.PI / 6) * 0.96)) < 1e-9);
  assert.ok(Math.abs(y - (400 - 400 * 0.96)) < 1e-9);
  // Positive tiltY: the right side moves away, so it is shorter than the left one.
  const q = projectedQuad(cam, 400, 800);
  assert.ok(q[2][1] - q[1][1] < q[3][1] - q[0][1]);
  // Positive tiltX: the top side moves away.
  const t = projectedQuad(camera(400, 800, 0, 30, 0), 400, 800);
  assert.ok(t[1][0] - t[0][0] < t[2][0] - t[3][0]);
  // In-plane rotation is the CSS one: clockwise with y downwards.
  const r = project(camera(400, 800, 90), [400, 400, 0]);
  assert.ok(Math.abs(r[0] - 200) < 1e-9 && Math.abs(r[1] - 600) < 1e-9);
});

test('outlines are closed, clockwise and with outward normals', () => {
  for (const outline of [roundedRectOutline(0, 0, 300, 600, 60, 8), squircleOutline(10, 20, 250, 290, 70, 8)]) {
    const cx = outline.reduce((s, o) => s + o.x, 0) / outline.length;
    const cy = outline.reduce((s, o) => s + o.y, 0) / outline.length;
    let area = 0;
    outline.forEach((o, i) => {
      const n = outline[(i + 1) % outline.length];
      area += o.x * n.y - n.x * o.y;
      assert.ok(Math.abs(Math.hypot(o.nx, o.ny) - 1) < 1e-9);
      assert.ok((o.x - cx) * o.nx + (o.y - cy) * o.ny > 0, 'outward normal');
    });
    assert.ok(area > 0, 'clockwise on screen');
  }
});

test('the edge profile goes from the face to the back without turning back', () => {
  const edge = { depth: 100, front: 12, back: 20, bulge: 3, under: 4 };
  const p = edgeProfile(edge);
  assert.equal(p[0].z, 0);
  assert.equal(p[0].inset, edgeInset(edge) + 4);
  assert.ok(Math.abs(p.at(-1)!.z + 100) < 1e-9);
  for (let i = 1; i < p.length; i++) assert.ok(p[i].z <= p[i - 1].z + 1e-9);
  assert.ok(Math.min(...p.map((q) => q.inset)) >= 0);
  const [glass, shell] = splitProfile(p, 6);
  assert.ok(glass.every((q) => q.inset >= 6 - 1e-9));
  assert.equal(glass.at(-1)!.inset, 6);
  assert.deepEqual(glass.at(-1), shell[0]);
});

test('only the faces turned towards the viewer are drawn', () => {
  const solid = { outline: roundedRectOutline(0, 0, 400, 800, 60, 6), profile: edgeProfile({ depth: 40, front: 5, back: 5 }), material: metal };
  const xs = (f: { points: number[] }) => [f.points[0], f.points[2], f.points[4], f.points[6]];
  const count = (cam: ReturnType<typeof camera>) => {
    const faces = solidFaces(cam, solid);
    const [l, r] = [project(cam, [0, 400, 0])[0], project(cam, [400, 400, 0])[0]];
    return { faces, left: faces.filter((f) => Math.max(...xs(f)) < l - 0.5).length, right: faces.filter((f) => Math.min(...xs(f)) > r + 0.5).length };
  };
  // Facing front: no side goes beyond the outline of the face.
  const front = count(camera(400, 800));
  assert.equal(front.left + front.right, 0);
  // Screen turned to the right: the left side appears, not the right one.
  const { faces: turned, left, right } = count(camera(400, 800, 0, 0, 30));
  assert.ok(left > 0);
  assert.equal(right, 0);
  for (const f of turned) assert.ok(f.points.every(Number.isFinite) && /^rgb\(/.test(f.fill));
});

test('tilt: limits, reset and undo', () => {
  const p = base();
  const r = applyOp(p, { op: 'element.update', id: 'phone_list', patch: { tiltX: 12.34, tiltY: 200 } });
  assert.equal(phone(r.project).tiltX, 12.3);
  assert.equal(phone(r.project).tiltY, MAX_TILT);
  // Tilt does not change position or size: the layout stays the flat one.
  for (const k of ['x', 'y', 'w', 'h'] as const) assert.equal(phone(r.project)[k], phone(p)[k]);
  // Undo: the fields are missing again.
  const undone = applyOp(r.project, r.inverse[0]).project;
  assert.deepEqual(phone(undone), phone(p));
  // Zero and null remove the field.
  const zero = applyOp(r.project, { op: 'element.update', id: 'phone_list', patch: { tiltX: 0, tiltY: null } }).project;
  assert.ok(!('tiltX' in phone(zero)) && !('tiltY' in phone(zero)));
  assert.throws(() => applyOp(p, { op: 'element.update', id: 'phone_list', patch: { tiltY: 'tanto' } }), OpError);
  assert.throws(() => applyOp(p, { op: 'element.update', id: 'title_1', patch: { tiltY: 10 } }), OpError);
});
