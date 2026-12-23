// End-to-end test of the MCP connection against the local service.
// Usage: npx tsx tests/mcp-smoke.ts <demo captures folder>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { freePort, stopService } from './test-service.ts';

const captures = path.resolve(process.argv[2] ?? '../demo-ios/captures');
const client = new Client({ name: 'smoke', version: '0' });
// Always a separate service and data: never the projects folder nor the service of whoever is working.
const port = await freePort();
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-mcp-smoke-'));
await client.connect(new StdioClientTransport({ command: process.execPath, args: ['--import', 'tsx', 'mcp/server.ts'], cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, STUDIO_PORT: port, SLICEDBREAD_DATA: data } as Record<string, string> }));

type Content = { type: string; text?: string; data?: string }[];
async function tool(name: string, args: Record<string, unknown>): Promise<{ json: any; content: Content; isError: boolean }> {
  const r = (await client.callTool({ name, arguments: args })) as { content: Content; isError?: boolean };
  let json: unknown = null;
  try {
    json = JSON.parse(r.content[0]?.text ?? 'null');
  } catch {
    json = r.content[0]?.text;
  }
  return { json, content: r.content, isError: !!r.isError };
}

const tools = (await client.listTools()).tools.map((t) => t.name);
console.log('tools:', tools.join(', '));

const created = await tool('create_project', { name: 'MCP test', template: 'perspective', sourceLocale: 'en-US', locales: ['it'] });
const id = created.json.id as string;
console.log('project:', id);

const blocked0 = await tool('export_project', { project: id });
assert.equal(blocked0.json.exported, false, 'without captures the final export must be blocked');
assert.equal(blocked0.json.issues.filter((i: any) => i.code === 'capture-missing').length, 4);

const imported = await tool('import_captures_folder', { project: id, folder: captures });
assert.equal(imported.json.imported.length, 4, JSON.stringify(imported.json));

const set = await tool('set_texts', { project: id, texts: [{ elementId: 'title_2', locale: 'it', text: 'Ogni tappa\nsotto controllo' }] });
assert.equal(set.json.texts.it.title_2, 'Ogni tappa\nsotto controllo');
assert.equal(set.json.texts['en-US'].title_2, 'Right where\nyou need it');

const moved = await tool('update_element', { project: id, elementId: 'phone_2', patch: { rotation: 8 } });
assert.equal(moved.json.element.rotation, 8);

const stale = await tool('update_element', { project: id, elementId: 'nope', patch: { x: 1 } });
assert.ok(stale.isError);

const check = await tool('check_project', { project: id });
assert.equal(check.json.ok, true, JSON.stringify(check.json.issues));

const long = await tool('set_texts', { project: id, texts: [{ elementId: 'title_1', locale: 'it', text: 'Un titolo decisamente troppo lungo che non può entrare nel riquadro previsto per questa immagine dello store' }] });
assert.ok(!long.isError);
const check2 = await tool('check_project', { project: id });
assert.ok(check2.json.issues.some((i: any) => i.code === 'text-overflow' && i.locale === 'it'), 'clipped title not detected');
assert.ok(!check2.json.issues.some((i: any) => i.locale === 'en-US' && i.severity === 'error'), 'the source language must have no errors');
await tool('set_texts', { project: id, texts: [{ elementId: 'title_1', locale: 'it', text: 'Guardalo da\nun’altra parte' }] });

const preview = await tool('render_preview', { project: id, locale: 'it', gap: 12 });
assert.equal(preview.content[0].type, 'image');
console.log('PNG preview:', Math.round((preview.content[0].data!.length * 3) / 4 / 1024), 'kB');

const done = await tool('export_project', { project: id });
assert.equal(done.json.exported, true, JSON.stringify(done.json.issues));
assert.equal(done.json.files.length, 8);
assert.ok(done.json.files.every((f: any) => f.width === 1320 && f.height === 2868));
console.log('export:', done.json.message, '→', done.json.folder);

// Missing capture: the final export is blocked, the draft is not.
const del = await fetch(`http://127.0.0.1:${port}/api/projects/${id}/captures/it/detail`, { method: 'DELETE' });
assert.ok(del.ok);
const blocked = await tool('export_project', { project: id });
assert.equal(blocked.json.exported, false);
assert.deepEqual(blocked.json.issues.filter((i: any) => i.severity === 'error').map((i: any) => `${i.code}:${i.locale}:${i.scene}`), ['capture-missing:it:detail']);
const draft = await tool('export_project', { project: id, draft: true });
assert.equal(draft.json.exported, true);
console.log('blocked:', blocked.json.message, '| draft:', draft.json.message);

await fetch(`http://127.0.0.1:${port}/api/projects/${id}`, { method: 'DELETE' });
await client.close();
// The test service would stay on: stop it.
stopService(port);
fs.rmSync(data, { recursive: true, force: true });
console.log('OK');
