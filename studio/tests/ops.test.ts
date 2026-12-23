import assert from 'node:assert/strict';
import test from 'node:test';
import { captureMatrix, guessCapture } from '../shared/captures.ts';
import { measureChecks, staticChecks } from '../shared/checks.ts';
import { FORMATS, STORE_GAP, frameX, type Project } from '../shared/model.ts';
import { OpError, applyOp, applyOps, type Op } from '../shared/ops.ts';
import { createProject } from '../shared/template.ts';
import { testProject } from './fixture.ts';

const W = FORMATS['iphone-6.9'].width;
const base = (): Project => testProject('t', 'Test', { sourceLocale: 'en-US', locales: ['it'] });
const cap = (sha: string, w = 1320, h = 2868) => ({ file: 'x.png', width: w, height: h, sha, updatedAt: '' });

function withCaptures(p: Project): Project {
  let cur = p;
  let n = 0;
  for (const locale of p.locales) for (const scene of p.scenes) cur = applyOp(cur, { op: 'capture.set', locale, scene, info: cap(`s${n++}`) }).project;
  return cur;
}

test('the layout is shared: moving an element does not touch the texts per language', () => {
  const p = base();
  const r = applyOp(p, { op: 'element.update', id: 'title_2', patch: { y: 900 } });
  assert.equal(r.project.elements.find((e) => e.id === 'title_2')!.y, 900);
  assert.deepEqual(r.project.texts, p.texts);
  assert.notEqual(r.project.texts.it.title_2, r.project.texts['en-US'].title_2);
});

test('every operation has an inverse that restores the initial state', () => {
  const p = withCaptures(base());
  const ops: Op[] = [
    { op: 'element.update', id: 'phone_detail', patch: { x: 10, rotation: 30, w: 500 } },
    { op: 'text.set', id: 'title_1', locale: 'it', text: 'Ciao' },
    { op: 'element.remove', id: 'title_3' },
    { op: 'frame.add', frame: { id: 'f4', name: 'Quattro' }, index: 1 },
    { op: 'frame.move', id: 'f1', index: 2 },
    { op: 'frame.remove', id: 'f2' },
    { op: 'locale.add', locale: 'fr-FR' },
    { op: 'locale.remove', locale: 'it' },
    { op: 'project.update', patch: { cropGap: 40, name: 'Other' } },
    { op: 'element.move', id: 'phone_list', index: 2 },
  ];
  for (const op of ops) {
    const r = applyOp(p, op);
    assert.notDeepEqual(r.project, p, op.op);
    assert.deepEqual(applyOps(r.project, r.inverse).project, p, `inverse of ${op.op}`);
  }
  const all = applyOps(p, ops);
  assert.deepEqual(applyOps(all.project, all.inverse).project, p);
});

test('the phone height follows the width', () => {
  const p = base();
  const before = p.elements.find((e) => e.id === 'phone_list')!;
  const after = applyOp(p, { op: 'element.update', id: 'phone_list', patch: { w: before.w / 2, h: 5 } }).project.elements.find((e) => e.id === 'phone_list')!;
  assert.ok(Math.abs(after.h / after.w - before.h / before.w) < 0.01);
});

test('removing an image deletes its elements and moves the ones on its right', () => {
  const p = base();
  const r = applyOp(p, { op: 'frame.remove', id: 'f1' }).project;
  assert.equal(r.frames.length, 2);
  assert.ok(!r.elements.some((e) => e.id === 'title_1' || e.id === 'phone_list'));
  assert.equal(r.elements.find((e) => e.id === 'title_2')!.x, p.elements.find((e) => e.id === 'title_2')!.x - W - p.cropGap);
  assert.ok(!('title_1' in r.texts.it));
});

test('invalid operations are rejected', () => {
  const p = base();
  assert.throws(() => applyOp(p, { op: 'locale.remove', locale: 'en-US' }), OpError);
  assert.throws(() => applyOp(p, { op: 'element.update', id: 'title_1', patch: { scene: 'x' } }), OpError);
  assert.throws(() => applyOp(p, { op: 'element.update', id: 'title_1', patch: { x: 'a' } }), OpError);
  assert.throws(() => applyOp(p, { op: 'scene.remove', scene: 'list' }), OpError);
  assert.throws(() => applyOp(p, { op: 'text.set', id: 'title_1', locale: 'de', text: 'x' }), OpError);
  assert.throws(() => applyOp(p, { op: 'locale.add', locale: 'not a locale' }), OpError);
});

test('checks: missing captures, duplicates, declared language and proportions', () => {
  const p = base();
  assert.equal(staticChecks(p).filter((i) => i.code === 'capture-missing').length, 4);
  const full = withCaptures(p);
  assert.deepEqual(staticChecks(full), []);
  const dup = applyOp(full, { op: 'capture.set', locale: 'it', scene: 'list', info: full.captures['en-US'].list }).project;
  assert.ok(staticChecks(dup).some((i) => i.code === 'capture-duplicate' && i.locale === 'it' && i.severity === 'error'));
  const wrong = applyOp(full, { op: 'capture.set', locale: 'it', scene: 'list', info: { ...cap('z'), declaredLocale: 'en-US' } }).project;
  assert.ok(staticChecks(wrong).some((i) => i.code === 'capture-locale'));
  const size = applyOp(full, { op: 'capture.set', locale: 'it', scene: 'list', info: cap('q', 2048, 2732) }).project;
  assert.ok(staticChecks(size).some((i) => i.code === 'capture-size' && i.severity === 'error'));
  const untranslated = applyOp(full, { op: 'text.set', id: 'title_1', locale: 'it', text: full.texts['en-US'].title_1 }).project;
  assert.ok(staticChecks(untranslated).some((i) => i.code === 'text-untranslated' && i.severity === 'warning'));
  // The highlight between asterisks does not cross a line break.
  const accented = applyOp(full, { op: 'element.update', id: 'title_1', patch: { accentColor: '#ff0000' } }).project;
  const open = applyOp(accented, { op: 'text.set', id: 'title_1', locale: 'it', text: 'Tutto in *una\nlista*' }).project;
  assert.ok(staticChecks(open).some((i) => i.code === 'text-accent-open' && i.locale === 'it' && i.elementId === 'title_1'));
  const closed = applyOp(accented, { op: 'text.set', id: 'title_1', locale: 'it', text: 'Tutto in *una*\n*lista*' }).project;
  assert.ok(!staticChecks(closed).some((i) => i.code === 'text-accent-open'));
});

test('checks on measured texts: outside their box and cut by the edge', () => {
  const p = base();
  const line = (x: number, w: number) => ({ x, y: 100, w, h: 80 });
  assert.deepEqual(measureChecks(p, 'it', [{ elementId: 'title_1', overflow: false, lines: [line(100, 800)] }]), []);
  assert.equal(measureChecks(p, 'it', [{ elementId: 'title_1', overflow: true, lines: [line(100, 800)] }])[0].code, 'text-overflow');
  assert.equal(measureChecks(p, 'it', [{ elementId: 'title_1', overflow: false, lines: [line(W - 200, 400)] }])[0].code, 'text-split');
  const allowed = applyOp(p, { op: 'element.update', id: 'title_1', patch: { allowSplit: true } }).project;
  assert.deepEqual(measureChecks(allowed, 'it', [{ elementId: 'title_1', overflow: false, lines: [line(W - 200, 400)] }]), []);
  const gap = applyOp(p, { op: 'project.update', patch: { cropGap: 100 } }).project;
  assert.equal(measureChecks(gap, 'it', [{ elementId: 'title_1', overflow: false, lines: [line(W + 10, 60)] }])[0].code, 'text-outside');
});

test('graphics and Apple Watch: adding, validation and proportions', () => {
  const p = base();
  const graphic = { id: 'g1', name: 'Wreath', type: 'graphic' as const, graphic: 'laurel-wreath', color: '#fff', x: 0, y: 0, w: 400, h: 356, rotation: 0, opacity: 1 };
  const added = applyOp(p, { op: 'element.add', element: graphic });
  assert.deepEqual(applyOps(added.project, added.inverse).project, p);
  assert.throws(() => applyOp(p, { op: 'element.add', element: { ...graphic, graphic: 'missing' } }), OpError);
  const recolored = applyOp(added.project, { op: 'element.update', id: 'g1', patch: { color: '#0a7aff', flipX: true } }).project.elements.find((e) => e.id === 'g1')!;
  assert.equal(recolored.type === 'graphic' && recolored.color, '#0a7aff');

  const watch = applyOp(p, { op: 'element.update', id: 'phone_list', patch: { device: 'watch' } }).project;
  const el = watch.elements.find((e) => e.id === 'phone_list')!;
  assert.ok(Math.abs(el.h / el.w - 520 / 320) < 0.01, 'predefinito: Ultra');
  const patch = (p0: Project, patch: Record<string, unknown>) => applyOp(p0, { op: 'element.update', id: 'phone_list', patch }).project;
  const find = (p0: Project) => p0.elements.find((e) => e.id === 'phone_list')! as Project['elements'][number] & { watchFinish?: string };
  const series = patch(watch, { watchModel: 'series', watchFinish: 'titanium-gold', band: 'milanese' });
  assert.ok(Math.abs(find(series).h / find(series).w - 520 / 300) < 0.01, 'Series is narrower');
  // When the model changes, a finish that does not exist for the new one is removed.
  assert.equal(find(patch(series, { watchModel: 'ultra' })).watchFinish, undefined);
  // Without the band the element shrinks to the case alone.
  const bare = find(patch(series, { band: 'none' }));
  assert.ok(bare.h / bare.w < 1.2, 'without band');
  assert.throws(() => patch(watch, { watchModel: 'se7' }), OpError);
  assert.throws(() => patch(watch, { band: 'pelle' }), OpError);
  // A capture with watch proportions is accepted for a watch scene, not for a phone.
  const cap = { file: 'x.png', width: 410, height: 502, sha: 'w', updatedAt: '' };
  const withCap = applyOp(watch, { op: 'capture.set', locale: 'it', scene: 'list', info: cap }).project;
  assert.ok(!staticChecks(withCap, ['it']).some((i) => i.code === 'capture-size'));
  const phoneCap = applyOp(p, { op: 'capture.set', locale: 'it', scene: 'list', info: cap }).project;
  assert.ok(staticChecks(phoneCap, ['it']).some((i) => i.code === 'capture-size' && i.severity === 'error'));
});

test('every template builds in all formats with texts for every language', async () => {
  const { TEMPLATES, BLANK_TEMPLATE } = await import('../shared/template.ts');
  for (const t of [BLANK_TEMPLATE, ...TEMPLATES]) {
    for (const format of Object.keys(FORMATS)) {
      const project = createProject('t', 'T', { template: t.id, format, sourceLocale: 'en-US', locales: ['it', 'fr-FR'] });
      assert.ok(project.frames.length >= 3, t.id);
      for (const el of project.elements) {
        if (el.type !== 'text') continue;
        for (const loc of project.locales) assert.ok(project.texts[loc][el.id]?.trim(), `${t.id}/${el.id}/${loc}`);
      }
      // Every element passes the same validation as the editor operations.
      let rebuilt: Project = { ...project, elements: [], texts: Object.fromEntries(project.locales.map((l) => [l, {}])) };
      for (const el of project.elements) rebuilt = applyOp(rebuilt, { op: 'element.add', element: el }).project;
      assert.deepEqual(rebuilt.elements, project.elements, `${t.id}/${format}`);
    }
  }
});

test('template bands cover the images entirely, also with the store gap', () => {
  const cases: [string, string, number, number][] = [['lagoon', 'band', 0, 2], ['terracotta', 'band', 0, 2], ['tomato', 'band', 0, 1], ['forest', 'dark_1', 0, 1], ['forest', 'dark_3', 2, 1], ['ember', 'fade_4', 3, 1]];
  for (const [template, id, from, count] of cases) {
    const project = createProject('t', 'T', { template, format: 'iphone-6.9', sourceLocale: 'it', locales: [] });
    assert.ok(project.cropGap > 0, 'the store gap is on');
    const el = project.elements.find((e) => e.id === id)!;
    assert.equal(el.x, frameX(project, from), `${template}/${id}: left edge`);
    assert.equal(el.x + el.w, frameX(project, from + count - 1) + FORMATS[project.format].width, `${template}/${id}: right edge`);
  }
});

test('optional fields are removed with null and undo restores them', () => {
  const p = base();
  const hidden = applyOp(p, { op: 'element.update', id: 'title_1', patch: { hidden: true } });
  // The inverse must survive the JSON trip to the service.
  const inverse = JSON.parse(JSON.stringify(hidden.inverse));
  assert.deepEqual(applyOps(hidden.project, inverse).project, p);
  const watch = applyOp(p, { op: 'element.update', id: 'phone_list', patch: { device: 'watch', bandColor: '#ff0000' } }).project;
  const auto = applyOp(watch, { op: 'element.update', id: 'phone_list', patch: { bandColor: null } }).project.elements.find((e) => e.id === 'phone_list')!;
  assert.ok(!('bandColor' in auto));
  assert.throws(() => applyOp(p, { op: 'element.update', id: 'title_1', patch: { color: null } }), OpError);
});

test('watches: even black border around the screen and capture proportions', async () => {
  const { WATCH_MODELS } = await import('../shared/model.ts');
  for (const [id, m] of Object.entries(WATCH_MODELS)) {
    const c = m.caseRect, s = m.screenRect, g = m.glassInset;
    const borders = [s.x - (c.x + g), c.x + c.w - g - (s.x + s.w), s.y - (c.y + g), c.y + c.h - g - (s.y + s.h)];
    assert.ok(Math.max(...borders) - Math.min(...borders) < 0.3, `${id}: borders ${borders.map((b) => b.toFixed(1))}`);
    assert.ok(Math.abs(s.h / s.w - m.screen.height / m.screen.width) < 0.003, `${id}: screen proportions`);
    // Concentric corners: screen radius = glass radius minus the border.
    assert.ok(Math.abs(s.r - (c.r - g - borders[0])) < 0.6, `${id}: screen radius`);
    assert.ok(Math.abs(c.y + c.h / 2 - m.view.h / 2) < 0.6, `${id}: case centered vertically`);
  }
});

test('changing the gap between the crops keeps every element still in its own crop', () => {
  const p = base();
  assert.equal(p.cropGap, STORE_GAP);
  const offsets = (q: Project) => q.elements.map((el) => {
    const fi = Math.min(q.frames.length - 1, Math.max(0, Math.floor((el.x + el.w / 2) / (W + q.cropGap))));
    return [el.id, fi, el.x - frameX(q, fi)];
  });
  // An element centered in the third image stays centered.
  const third = p.elements.find((el) => el.id === 'title_3')!;
  const centered = applyOp(p, { op: 'element.update', id: 'title_3', patch: { x: frameX(p, 2) + Math.round((W - third.w) / 2) } }).project;
  for (const gap of [0, 7, 300]) {
    const r = applyOp(centered, { op: 'project.update', patch: { cropGap: gap } });
    assert.deepEqual(offsets(r.project), offsets(centered), `gap ${gap}`);
    const t = r.project.elements.find((el) => el.id === 'title_3')!;
    assert.equal(t.x + t.w / 2, frameX(r.project, 2) + W / 2);
    assert.deepEqual(applyOps(r.project, r.inverse).project, centered);
  }
});

test('capture table: one cell per language with its status', () => {
  let p = base();
  const row = (q: Project, scene: string) => captureMatrix(q).find((r) => r.scene === scene)!;
  assert.deepEqual(row(p, 'list').cells.map((c) => [c.locale, c.status]), [['en-US', 'missing'], ['it', 'missing']]);
  assert.ok(row(p, 'list').usedBy.length > 0);
  p = applyOp(p, { op: 'capture.set', locale: 'en-US', scene: 'list', info: cap('a') }).project;
  assert.deepEqual(row(p, 'list').cells.map((c) => c.status), ['ok', 'missing']);
  // Same file in two languages: probably the wrong language.
  p = applyOp(p, { op: 'capture.set', locale: 'it', scene: 'list', info: cap('a') }).project;
  assert.deepEqual(row(p, 'list').cells.map((c) => [c.status, c.label]), [['ok', '1320×2868'], ['error', 'Same as another language']]);
  p = applyOp(p, { op: 'capture.set', locale: 'it', scene: 'list', info: cap('b', 1000, 1000) }).project;
  assert.deepEqual(row(p, 'list').cells.map((c) => [c.status, c.label]), [['ok', '1320×2868'], ['error', 'Wrong proportions']]);
  // A capture that no device uses is not a problem.
  p = applyOp(p, { op: 'scene.add', scene: 'extra' }).project;
  assert.deepEqual(row(p, 'extra').cells.map((c) => c.status), ['empty', 'empty']);
  assert.deepEqual(row(p, 'extra').usedBy, []);
});

test('capture and language from the file name', () => {
  const locales = ['en-US', 'it', 'pt-BR'];
  const scenes = ['list', 'detail', 'list-empty'];
  assert.deepEqual(guessCapture('list-it.png', locales, scenes), { locale: 'it', scene: 'list' });
  assert.deepEqual(guessCapture('en-US_detail.PNG', locales, scenes), { locale: 'en-US', scene: 'detail' });
  assert.deepEqual(guessCapture('pt list empty.png', locales, scenes), { locale: 'pt-BR', scene: 'list-empty' });
  assert.deepEqual(guessCapture('Simulator Screenshot 12.png', locales, scenes), { locale: undefined, scene: undefined });
  assert.deepEqual(guessCapture('detail.png', locales, scenes), { locale: undefined, scene: 'detail' });
  // "en" matches two languages: do not guess.
  assert.equal(guessCapture('en-list.png', ['en-US', 'en-GB'], scenes).locale, undefined);
});
