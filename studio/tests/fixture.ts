// Fixed test project for the tests: two phones and three titles on three images.
// It was the old "Panorama" template; the tests use it so they do not depend on the
// starting templates, which change.
import { Project } from '../shared/model.ts';
import { createProjectWith } from '../shared/template.ts';
import { builder, frames, numbered } from '../shared/template-kit.ts';

export function testProject(id: string, name: string, options: { format?: string; sourceLocale?: string; locales?: string[] } = {}): Project {
  return createProjectWith(id, name, (project) => {
    const b = builder(project);
    project.frames = frames(['List', 'Detail', 'Panorama']);
    project.background = { type: 'linear', angle: 115, stops: [{ color: '#1f3b2f', pos: 0 }, { color: '#2f6b4f', pos: 55 }, { color: '#d9a441', pos: 100 }] };
    b.phone('phone_list', 'Phone list', 'list', { centerW: 0.5, yH: 0.26, wW: 0.74 });
    b.phone('phone_detail', 'Phone detail', 'detail', { centerW: 2, yH: 0.3, wW: 0.8, rotation: 12 });
    for (let i = 0; i < 3; i++) b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { yH: 0.06, hH: 0.16, sizeW: 0.1 });
    project.elements = b.elements;
    return numbered('title',
      ['Everything\nin one list', 'Every detail\nat a glance', 'Ready when\nyou are'],
      ['Tutto in\nuna lista', 'Ogni dettaglio\na colpo d’occhio', 'Pronto\nquando vuoi']);
  }, options);
}
