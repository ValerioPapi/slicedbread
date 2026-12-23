// The service errors must be translated in the editor, and the ones with special
// advice for agents must still exist in the service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DICTIONARY } from '../shared/i18n.ts';
import { ERRORS, agentError } from '../mcp/errors.ts';
import { errorText } from '../shared/messages.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

/** The text that starts at `i` (single quotes or backtick), with {} in place of the values. */
function literal(src: string, i: number): string {
  const quote = src[i];
  let out = '';
  for (i++; src[i] !== quote; i++) {
    if (src[i] === '\\') out += src[++i];
    else if (quote === '`' && src.startsWith('${', i)) {
      let depth = 1;
      for (i += 2; depth > 0; i++) depth += src[i] === '{' ? 1 : src[i] === '}' ? -1 : 0;
      i--;
      out += '{}';
    } else out += src[i];
  }
  return out;
}

/** All the error phrases of the service and the operations. */
function servicePhrases(): Set<string> {
  const found = new Set<string>();
  for (const f of ['shared/ops.ts', ...fs.readdirSync(path.join(ROOT, 'server')).filter((n) => n.endsWith('.ts')).map((n) => `server/${n}`)]) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/(?:\bfail\(|HttpError\(\d+, (?:tk\()?|reason: )(?=['`])/g)) found.add(literal(src, m.index + m[0].length));
  }
  assert.ok(found.size > 80, `only ${found.size} phrases found`);
  return found;
}

test('every phrase with advice for agents still exists in the service', () => {
  const phrases = servicePhrases();
  assert.deepEqual(Object.keys(ERRORS).filter((s) => !phrases.has(s)), []);
});

test('values pass into the phrase for agents', () => {
  assert.match(agentError('Unknown operation: undefined'), /^Unknown operation: undefined\..*field "op" names it/);
  assert.equal(agentError('Project not found: x'), 'Project not found: x. See list_projects');
  assert.equal(agentError('Invalid line background: it needs at least {color}'), 'Invalid highlight: it needs at least {color}');
  assert.equal(agentError('Image 7 does not exist: the project has 4 (counting from 0)'), 'Image 7 does not exist: the project has 4 (counting from 0)');
  assert.equal(agentError('something else'), 'something else');
});

test('every service error is translated in the editor', () => {
  assert.deepEqual([...servicePhrases()].filter((s) => !(s in DICTIONARY)), []);
});

test('in the editor values pass into the translated phrase', () => {
  assert.equal(errorText('Project not found: x', 'en'), 'Project not found: x');
  assert.equal(errorText('Project not found: x', 'it'), 'Progetto non trovato: x');
  assert.equal(errorText('Could not draw the images for it: timeout: 30 s', 'es'), 'No se pudieron generar las imágenes para it: timeout: 30 s');
  assert.equal(errorText('Invalid line background: it needs at least {color}', 'it'), 'Fondo delle righe non valido: serve almeno {color}');
  assert.equal(errorText('File too large', 'it'), 'File troppo grande');
  assert.equal(errorText('something else', 'it'), 'something else');
});
