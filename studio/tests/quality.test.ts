import assert from 'node:assert/strict';
import test from 'node:test';
import type { Issue, TextMeasure } from '../shared/checks.ts';
import type { DeviceElement, Project, TextElement } from '../shared/model.ts';
import { applyOps } from '../shared/ops.ts';
import { applyAccepted, contrastChecks, contrastRatio, layoutChecks, luminance, type Pixels } from '../shared/quality.ts';
import { createProject } from '../shared/template.ts';

const text = (id: string, patch: Partial<TextElement> = {}): TextElement => ({
  id, name: id, type: 'text', x: 100, y: 100, w: 1100, h: 300, rotation: 0, opacity: 1,
  fontFamily: 'system-ui', fontSize: 110, fontWeight: 800, color: '#ffffff', align: 'center', valign: 'middle', lineHeight: 1.1, letterSpacing: 0, ...patch,
});

function project(...elements: (TextElement | DeviceElement)[]): Project {
  const p = createProject('q', 'Q', { sourceLocale: 'en-US', template: 'blank' });
  return applyOps(p, [{ op: 'scene.add', scene: 'list' }, ...elements.map((element) => ({ op: 'element.add' as const, element, texts: element.type === 'text' ? { 'en-US': 'Ciao' } : undefined }))]).project;
}

const line = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const codes = (issues: Issue[]) => issues.map((i) => `${i.code}:${i.elementId}`).sort();

test('small text, text shrunk by fitting and titles of different sizes', () => {
  const p = project(
    text('a', { fontSize: 110 }),
    text('b', { x: 1372 + 100, fontSize: 110, autoFit: true, minFontSize: 40 }),
    text('c', { x: 1372 + 100, y: 600, fontSize: 30 }),
    text('d', { x: 2744 + 100, fontSize: 60 }),
  );
  const m: TextMeasure[] = [
    { elementId: 'a', overflow: false, lines: [line(200, 150, 800, 120)], fontSize: 110 },
    { elementId: 'b', overflow: false, lines: [line(1500, 150, 800, 80)], fontSize: 70 },
    { elementId: 'c', overflow: false, lines: [line(1500, 650, 600, 34)], fontSize: 30 },
    { elementId: 'd', overflow: false, lines: [line(2900, 150, 600, 64)], fontSize: 60 },
  ];
  // b reduced to 70 px and d to 60: titles below 5.5%; c: secondary text below 2.6%.
  assert.deepEqual(codes(layoutChecks(p, 'en-US', m)), ['headline-size:b', 'headline-size:d', 'text-autofit:b', 'text-small:b', 'text-small:c', 'text-small:d']);
});

test('a large figure without letters does not count as a title', () => {
  const p = project(text('a', { fontSize: 110 }), text('b', { x: 1372 + 100, fontSize: 110 }), text('n', { x: 1372 + 100, y: 600, fontSize: 300 }));
  p.texts['en-US'].n = '$250 :star:';
  const m: TextMeasure[] = [
    { elementId: 'a', overflow: false, lines: [line(200, 150, 800, 120)], fontSize: 110 },
    { elementId: 'b', overflow: false, lines: [line(1500, 150, 800, 120)], fontSize: 110 },
    { elementId: 'n', overflow: false, lines: [line(1500, 650, 900, 320)], fontSize: 300 },
  ];
  assert.deepEqual(codes(layoutChecks(p, 'en-US', m)).filter((c) => c.startsWith('headline-size')), []);
  // With a letter the figure becomes a title again and the others look small.
  p.texts['en-US'].n = '$250 al mese';
  assert.deepEqual(codes(layoutChecks(p, 'en-US', m)).filter((c) => c.startsWith('headline-size')), ['headline-size:a']);
});

test('overlapping texts and text over a phone screen', () => {
  const phone: DeviceElement = { id: 'phone', name: 'Phone', type: 'device', scene: 'list', bezel: 'black', shadow: true, x: 200, y: 800, w: 900, h: 1, rotation: 0, opacity: 1 };
  const p = project(phone, text('a'), text('b', { y: 160 }));
  const m: TextMeasure[] = [
    { elementId: 'a', overflow: false, lines: [line(200, 150, 800, 120)], fontSize: 110 },
    { elementId: 'b', overflow: false, lines: [line(300, 200, 700, 120), line(300, 1000, 700, 120)], fontSize: 110 },
  ];
  assert.deepEqual(codes(layoutChecks(p, 'en-US', m)), ['text-over-screen:b', 'text-overlap:b']);
  // Below the phone (earlier in the order) the text does not cover it: no warning.
  const below = applyOps(p, [{ op: 'element.move', id: 'b', index: 0 }]).project;
  assert.ok(!codes(layoutChecks(below, 'en-US', m)).includes('text-over-screen:b'));
});

/** 400×300 background split in two: white on the left, black on the right. */
function halves(): Pixels {
  const w = 400, h = 300, data = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.fill(x < 200 ? 255 : 0, (y * w + x) * 3, (y * w + x) * 3 + 3);
  return { width: w, height: h, channels: 3, data };
}

test('contrast is measured on the background really behind the text', () => {
  assert.ok(Math.abs(contrastRatio(luminance(255, 255, 255), luminance(0, 0, 0)) - 21) < 0.01);
  const p = project(text('white'), text('black', { color: '#000000' }), text('label', { color: '#ffffff', highlight: { color: '#111111', padX: 20, padY: 6, radius: 10 } }));
  const px = halves();
  // Scale 0.25: the composition is 4 times the pixels. The white text is on white, the black one on black.
  const m: TextMeasure[] = [
    { elementId: 'white', overflow: false, lines: [line(40, 40, 600, 200)] },
    { elementId: 'black', overflow: false, lines: [line(900, 40, 600, 200)] },
    { elementId: 'label', overflow: false, lines: [line(40, 600, 600, 200)] },
  ];
  assert.deepEqual(codes(contrastChecks(p, 'en-US', m, px, 0.25)), ['text-contrast:black', 'text-contrast:white']);
  // Across white and black, the worst part counts.
  const across: TextMeasure[] = [{ elementId: 'black', overflow: false, lines: [line(400, 40, 800, 200)] }];
  assert.equal(contrastChecks(p, 'en-US', across, px, 0.25).length, 1);
  // With the outline the text stands out anyway: no warning.
  const stroked = applyOps(p, [{ op: 'element.update', id: 'white', patch: { strokeWidth: 6, strokeColor: '#000000' } }]).project;
  assert.deepEqual(codes(contrastChecks(stroked, 'en-US', m.slice(0, 1), px, 0.25)), []);
});

test('an accepted warning disappears, an error does not', () => {
  const p = project(text('a'));
  const issues: Issue[] = [
    { severity: 'warning', code: 'text-over-screen', elementId: 'a', locale: 'en-US', message: '' },
    { severity: 'warning', code: 'text-small', elementId: 'a', locale: 'en-US', message: '' },
    { severity: 'error', code: 'text-overflow', elementId: 'a', locale: 'en-US', message: '' },
  ];
  const accepted = applyOps(p, [{ op: 'project.update', patch: { acceptedIssues: ['text-over-screen:a:en-US', 'text-overflow:a'] } }]).project;
  const out = applyAccepted(accepted, issues);
  assert.deepEqual(out.map((i) => i.code), ['text-small', 'text-overflow']);
  assert.equal(out[0].key, 'text-small:a:en-US');
  // Without a language it applies to all.
  const all = applyOps(p, [{ op: 'project.update', patch: { acceptedIssues: ['text-small:a'] } }]).project;
  assert.deepEqual(applyAccepted(all, issues).map((i) => i.code), ['text-over-screen', 'text-overflow']);
});
