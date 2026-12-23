// Draws every starting template with the demo captures, in all the given languages,
// on a test service with temporary data. Saves one PNG per template and language
// and prints the warnings from the checks, so you can look at them.
// Usage: npx tsx tests/template-sheets.ts <working folder> [template ...]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { freePort, stopService } from './test-service.ts';
import { TEMPLATES } from '../shared/template.ts';

const work = path.resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('A working folder is required');
const only = process.argv.slice(3);
const data = path.join(work, 'data');
const shots = path.join(work, 'sheets');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(shots, { recursive: true });
const captures = path.resolve(process.env.CAPTURES ?? path.join(import.meta.dirname, '../../demo-ios/captures'));
const locales = (process.env.LOCALES ?? 'en-US,it').split(',');
const port = await freePort();

const client = new Client({ name: 'template-sheets', version: '0' });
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
  assert.ok(!r.isError, `${name}: ${r.content[0]?.text}`);
  return { json, content: r.content };
}

try {
  for (const t of TEMPLATES.filter((t) => !only.length || only.includes(t.id))) {
    const id = (await tool('create_project', { name: t.name, template: t.id, sourceLocale: locales[0], locales: locales.slice(1) })).json.id as string;
    await tool('import_captures_folder', { project: id, folder: captures });
    for (const locale of locales) {
      const shot = await tool('render_locales', { project: id, locales: [locale], width: 400 });
      const img = shot.content.find((c) => c.type === 'image');
      assert.ok(img?.data);
      fs.writeFileSync(path.join(shots, `${t.id}-${locale}.png`), Buffer.from(img.data, 'base64'));
    }
    const check = (await tool('check_project', { project: id })).json;
    const issues = (check.issues ?? []) as { severity: string; code: string; locale?: string; elementId?: string; message: string }[];
    console.log(`${t.id}: ${issues.length ? '' : 'no warnings'}`);
    for (const i of issues) console.log(`  ${i.severity} ${i.code} ${i.elementId ?? ''} ${i.locale ?? ''} — ${i.message}`);
  }
} finally {
  await client.close();
  stopService(port);
}
