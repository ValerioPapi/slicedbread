// The service errors are in English, written for a person in the editor. For some of
// them an agent needs more: the name of the tool or field to use, or the allowed
// values. {} stands for the values. tests/mcp-errors.test.ts checks that every
// phrase here still exists in the service.

import { fillPhrase, phraseMatcher } from '../shared/messages.ts';

export const ERRORS: Record<string, string> = {
  'Invalid background file: add the image to the project first': 'Invalid background file: choose it with set_background_image',
  'Invalid outline color': 'Invalid stroke color',
  'Invalid tilt': 'Invalid tilt: tiltX and tiltY go from -60 to 60',
  'Invalid device': 'Invalid device: use phone or watch',
  'Unknown capture: {}': 'Unknown scene: {}. Add it with scene.add or by importing its captures',
  'Invalid text size': 'Invalid font size',
  'Invalid line background: it needs at least {color}': 'Invalid highlight: it needs at least {color}',
  'Invalid image file: add it to the project first': 'Invalid image file: add it with add_image',
  'Invalid lens point': 'Invalid lens point: focusX and focusY go from 0 to 1',
  'Invalid zoom': 'Invalid zoom: from 1 to 12',
  'A cutout needs a capture': 'A cutout needs a capture (scene)',
  'Image not found: {}': 'Image (frame) not found: {}',
  'acceptedIssues must be a list of "code:element" keys': 'acceptedIssues must be a list of issue keys',
  'Invalid gap between images': 'Invalid cropGap',
  'Invalid image ID': 'Invalid or duplicate frame id',
  'Invalid capture name: use lowercase letters, digits, "-" or "_"': 'Invalid scene name: use lowercase letters, digits, "-" or "_"',
  'Capture already in the project: {}': 'Scene already in the project: {}',
  'Capture not in the project: {}': 'Scene not in the project: {}',
  'The capture "{}" is used by an element': 'The capture "{}" is used by an element: change its scene first',
  'Invalid element ID': 'Invalid or duplicate element id',
  'No capture {}/{}: add it before setting anchors': 'No capture {}/{}: import it before setting anchors',
  'The source language uses the shared layout: change the element without choosing a language': 'The source language uses the shared layout: change it with element.update',
  'Unknown operation: {}': 'Unknown operation: {}. Each operation is an object whose field "op" names it, e.g. {"op":"element.update","id":"title_1","patch":{"y":200}}',
  'Unknown template: {}': 'Unknown template: {}. See list_templates',
  'Several simulators are running ({}): choose which one to use.': 'Several simulators are booted ({}): say which one to use.',
  'Project not found: {}': 'Project not found: {}. See list_projects',
  'language not in the project ({}): add it first': 'language not in the project ({}): add it, or import with addLocales',
  'invalid capture name': 'invalid scene name',
};

const matchError = phraseMatcher(Object.keys(ERRORS));

/** The service error as agents read it; without specific advice it stays as it is. */
export function agentError(message: string): string {
  if (Object.hasOwn(ERRORS, message)) return ERRORS[message];
  const found = matchError(message);
  return found ? fillPhrase(ERRORS[found.phrase], found.values) : message;
}
