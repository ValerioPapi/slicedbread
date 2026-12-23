// Test of the MCP tools for agents (cutouts with anchors, stickers, tweaks per
// language, cutout images, previews and quality checks) against a test service on
// temporary data. Saves the previews so you can look at them.
// Usage: npx tsx tests/agent-smoke.ts [working folder, temporary if missing] [photo with a subject]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { freePort, stopService } from './test-service.ts';

const work = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), 'agent-smoke-')));
const photo = process.argv[3] ?? '/Library/User Pictures/Animals/Parrot.heic';
const data = path.join(work, 'data');
const shots = path.join(work, 'shots');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(shots, { recursive: true });
// With CAPTURES it uses a folder made by scripts/capture.sh, with the anchors next to the PNGs.
const captures = path.resolve(process.env.CAPTURES ?? path.join(import.meta.dirname, '../../demo-ios/captures'));
const port = await freePort();

const client = new Client({ name: 'agent-smoke', version: '0' });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: ['--import', 'tsx', 'mcp/server.ts'],
  cwd: path.resolve(import.meta.dirname, '..'),
  env: { ...process.env, STUDIO_PORT: port, SLICEDBREAD_DATA: data } as Record<string, string>,
}));

type Content = { type: string; text?: string; data?: string }[];
async function tool(name: string, args: Record<string, unknown>) {
  const r = (await client.callTool({ name, arguments: args })) as { content: Content; isError?: boolean };
  let json: any = null;
  try {
    json = JSON.parse(r.content[0]?.text ?? 'null');
  } catch {
    json = r.content[0]?.text;
  }
  if (r.isError) console.log(`  ${name} → error: ${r.content[0]?.text}`);
  return { json, content: r.content, isError: !!r.isError };
}
function save(name: string, content: Content) {
  const img = content.find((c) => c.type === 'image');
  assert.ok(img?.data, `${name}: no image`);
  fs.writeFileSync(path.join(shots, name), Buffer.from(img.data, 'base64'));
}

try {
  const tools = (await client.listTools()).tools.map((t) => t.name);
  for (const t of ['get_design_guide', 'render_frame', 'render_locales', 'render_store_view', 'add_image', 'remove_background', 'lift_from_device', 'set_capture_anchors', 'set_layout_for_locale']) assert.ok(tools.includes(t), `missing ${t}`);
  console.log(`${tools.length} tools`);
  const guide = await tool('get_design_guide', {});
  assert.match(guide.json, /Working loop/);

  const id = (await tool('create_project', { name: 'Agent test', template: 'perspective', sourceLocale: 'en-US', locales: ['it'] })).json.id as string;
  const imported = await tool('import_captures_folder', { project: id, folder: captures });
  assert.equal(imported.json.imported.length, 4);
  const project0 = (await tool('get_project', { project: id })).json;
  console.log('imported anchors:', JSON.stringify(project0.anchors ?? imported.json.anchors ?? null).slice(0, 300));

  // Anchor of the first card; in Italian it is moved to the third card, as if the layout were different:
  // the cutout must follow it.
  await tool('set_capture_anchors', { project: id, scene: 'list', locale: 'en-US', anchors: { 'card-1': { x: 0.0455, y: 0.2116, w: 0.909, h: 0.2426 } } });
  await tool('set_capture_anchors', { project: id, scene: 'list', locale: 'it', anchors: { 'card-1': { x: 0.0455, y: 0.7313, w: 0.909, h: 0.2426 } } });

  const lifted = await tool('lift_from_device', { project: id, deviceId: 'phone_1', anchor: 'card-1', scale: 1.15, rotate: -4, dx: 30 });
  assert.ok(!lifted.isError);
  const cutoutId = lifted.json.element.id as string;
  console.log('cutout:', cutoutId, JSON.stringify({ x: Math.round(lifted.json.element.x), y: Math.round(lifted.json.element.y), w: Math.round(lifted.json.element.w) }));

  // Sticker title that fits its box.
  const sticker = await tool('update_element', {
    project: id, elementId: 'title_2',
    patch: { highlight: { color: '#ff5a36', padX: 28, padY: 8, radius: 14 }, color: '#ffffff', rotation: -5, autoFit: true, minFontSize: 70 },
  });
  assert.ok(!sticker.isError);
  await tool('set_texts', { project: id, texts: [
    { elementId: 'title_2', locale: 'en-US', text: 'Every *detail*\nat a glance' },
    { elementId: 'title_2', locale: 'it', text: 'Ogni dettaglio del percorso\nsotto controllo :pin:' },
  ] });
  await tool('update_element', { project: id, elementId: 'title_2', patch: { accentColor: '#ffe14d' } });

  // Tweak for Italian only.
  const local = await tool('set_layout_for_locale', { project: id, elementId: 'title_1', locale: 'it', y: 300 });
  assert.ok(!local.isError);
  assert.equal(Math.round(local.json.localeLayout?.dy), 71, JSON.stringify(local.json));

  // Image cut out from a photo, above the phone of the second image.
  if (fs.existsSync(photo)) {
    const added = await tool('add_image', { project: id, path: photo, removeBackground: true, frame: 1, w: 520, x: 1372 + 760, y: 1900, rotation: 8, name: 'Parrot' });
    assert.ok(!added.isError);
    console.log('cutout image:', added.json.file.width, '×', added.json.file.height, 'element h', added.json.element.h);
    const plain = await tool('add_image', { project: id, path: photo, frame: 3, w: 400, x: 4116 + 60, y: 2300 });
    const removed = await tool('remove_background', { project: id, elementId: plain.json.element.id });
    assert.ok(!removed.isError);
    assert.notEqual(removed.json.element.file, plain.json.element.file);
    assert.ok(removed.json.element.dropShadow);
  } else console.log('test photo missing: add_image not tested');

  save('frame-1-en.png', (await tool('render_frame', { project: id, locale: 'en-US', frame: 0, width: 660 })).content);
  save('frame-1-it.png', (await tool('render_frame', { project: id, locale: 'it', frame: 0, width: 660 })).content);
  save('frame-2-it.png', (await tool('render_frame', { project: id, locale: 'it', frame: 1, width: 660 })).content);
  save('locales.png', (await tool('render_locales', { project: id })).content);
  save('store-en.png', (await tool('render_store_view', { project: id, locale: 'en-US' })).content);

  const check = await tool('check_project', { project: id });
  console.log(`checks: ${check.json.errors} errors, ${check.json.warnings} warnings`);
  for (const i of check.json.issues) console.log(`  ${i.severity} ${i.key ?? i.code}: ${i.message}`);
  const warning = check.json.issues.find((i: any) => i.severity === 'warning' && i.key);
  if (warning) {
    const p = (await tool('get_project', { project: id })).json;
    await tool('apply_operations', { project: id, operations: [{ op: 'project.update', patch: { acceptedIssues: [...(p.acceptedIssues ?? []), warning.key] } }] });
    const again = await tool('check_project', { project: id });
    assert.ok(!again.json.issues.some((i: any) => i.key === warning.key), 'accepted warning still present');
    console.log('accepted:', warning.key);
  }
  console.log('project:', id, '— previews in', shots);
} finally {
  await client.close();
  stopService(port);
}
