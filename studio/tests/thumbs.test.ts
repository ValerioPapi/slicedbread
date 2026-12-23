// Thumbnails of "Your projects" (server/thumbs.ts): the key changes with the
// project and with the build, a valid thumbnail is read from disk without drawing
// it, an abandoned request leaves the queue.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-thumbs-'));
process.env.SLICEDBREAD_DATA = data;
const { applyProjectOps, listProjects } = await import('../server/store.ts');
const { THUMB_FILE, getThumb, setThumbDist, thumbKey, thumbsRendered } = await import('../server/thumbs.ts');
const { testProject } = await import('./fixture.ts');

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-dist-'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html>');
setThumbDist(dist);

fs.mkdirSync(path.join(data, 'demo'));
fs.writeFileSync(path.join(data, 'demo', 'project.json'), JSON.stringify(testProject('demo', 'Demo', { locales: ['en-US', 'it'] })));

test('the key changes with every project edit and every new build', async () => {
  const first = thumbKey('demo');
  await applyProjectOps('demo', [{ op: 'locale.add', locale: 'de-DE' }]);
  const second = thumbKey('demo');
  assert.notEqual(second, first);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>new build</title>');
  assert.notEqual(thumbKey('demo'), second);
});

test('a thumbnail that is still valid is read from disk, without drawing it', async () => {
  const fake = Buffer.from('saved thumbnail');
  fs.writeFileSync(path.join(data, 'demo', THUMB_FILE), fake);
  fs.writeFileSync(path.join(data, 'demo', '.thumb.json'), JSON.stringify({ key: thumbKey('demo') }));
  const before = thumbsRendered();
  const got = await getThumb('demo');
  assert.deepEqual(got.png, fake);
  assert.equal(got.key, thumbKey('demo'));
  assert.equal(thumbsRendered(), before);
});

test('an old thumbnail is not served; giving up removes the project from the queue', async () => {
  await applyProjectOps('demo', [{ op: 'locale.remove', locale: 'de-DE' }]);
  const abort = new AbortController();
  abort.abort();
  const before = thumbsRendered();
  await assert.rejects(getThumb('demo', abort.signal), /no longer needed/);
  assert.equal(thumbsRendered(), before);
});

test('the project list carries thumbnail proportions and color', async () => {
  const [p] = await listProjects();
  assert.equal(p.id, 'demo');
  // Three 1320×2868 images with the project gap between one and the next.
  assert.ok(Math.abs(p.aspect - (3 * 1320 + 2 * 52) / 2868) < 0.02, String(p.aspect));
  assert.equal(p.tint, '#1f3b2f');
});
