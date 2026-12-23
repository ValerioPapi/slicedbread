// SVG ids are valid across the whole page and `url(#…)` takes the first one found.
// When several compositions are together (template thumbnails, languages side by
// side, store images) the ids must not repeat, otherwise a 3D phone takes the
// shapes of another one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Composition } from '../src/Composition.tsx';
import { createProject } from '../shared/template.ts';

function duplicateIds(html: string): string[] {
  const seen = new Map<string, number>();
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
}

test('two compositions with 3D phones and watches do not repeat SVG ids', () => {
  // Lagoon and Nocturne both have a tilted phone called phone_1.
  const a = createProject('a', 'A', { template: 'lagoon', locales: ['en-US', 'it'] });
  const b = createProject('b', 'B', { template: 'nocturne', locales: ['en-US', 'it'] });
  const watch = createProject('w', 'W', { template: 'lagoon', locales: ['en-US'] });
  watch.elements.push(
    { ...watch.elements.find((e) => e.type === 'device')!, id: 'watch_flat', type: 'device', device: 'watch', tiltX: 0, tiltY: 0 } as never,
    { ...watch.elements.find((e) => e.type === 'device')!, id: 'watch_3d', type: 'device', device: 'watch', tiltX: 10, tiltY: 20 } as never,
  );
  const html = renderToStaticMarkup(createElement('div', null,
    createElement(Composition, { project: a, locale: 'en-US', mock: true }),
    createElement(Composition, { project: a, locale: 'it', mock: true }),
    createElement(Composition, { project: b, locale: 'en-US', mock: true }),
    createElement(Composition, { project: watch, locale: 'en-US', mock: true }),
    createElement(Composition, { project: watch, locale: 'en-US', mock: true }),
  ));
  assert.match(html, /mask="url\(#/, 'the test must contain a 3D phone');
  assert.deepEqual(duplicateIds(html), []);
});
