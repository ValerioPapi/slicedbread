# How it is built

```text
studio/shared    model, operations, checks, templates: used by editor, service and MCP
studio/server    local HTTP service: storage, rendering and export with Chrome
studio/src       editor (React, Vite)
studio/mcp       MCP server and guide.md, the guide for agents
studio/capture-ios, studio/tools/capture-ios.ts    captures of any iOS app
demo-ios         Altavia, the sample app
projects         one folder per project: project.json, captures/<locale>/<scene>.png, assets, exports
```

- **One writer.** Only the service reads and writes `project.json`. Editor and agents send the same
  operations (`shared/ops.ts`), each with its inverse for undo. A change is refused when someone else
  touched the same fields after the revision it started from.
- **What you see is what you export.** Editor and export draw the same React component. The export
  photographs it in Chrome and cuts one PNG per image. Two exports of the same project can differ
  by a shade in a few pixels, because of the graphics card.
- **Space between images.** The canvas keeps the gap the store shows between screenshots
  (`cropGap`), so what crosses the edge lines up there.
- **Anchors.** Named boxes of app elements, saved with each capture. A cutout tied to an anchor
  takes the right piece in every language.
- **3D.** Phones and watches are small meshes projected in `shared/solid.ts` and drawn as SVG. No WebGL.
- **Capture.** A UI test with no target app opens yours by bundle identifier and follows the plan, in
  its own simulator. Logs are in `studio/.cache/capture-ios`.
- **Background removal** uses macOS Vision, locally.

Port and data folder can be changed with `STUDIO_PORT` and `SLICEDBREAD_DATA`.

## Languages in the code

Write everything in English: code, comments, test names, docs, commit messages.

Interface texts are written in English inside `t()`; the Italian and Spanish translations are in
`studio/shared/locales`, keyed by the English phrase. A context after `@@` tells apart equal English
words (`'Light@@weight'`) and is never shown. Service errors, warnings and the names in the built-in
templates work the same way: born in English, translated by the editor. Agents always get English.

Italian and Spanish appear elsewhere only as sample content for those two languages. The one
exception is `FORMER_IDS` in `studio/shared/template.ts`: the ids the templates had before they were
renamed, kept so that older scripts still work.

## Tests

From `studio`:

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build && npx tsx tests/mcp-smoke.ts
```

```bash
npx tsx tests/agent-smoke.ts /tmp/slicedbread-test
```

The last two start a temporary service with temporary data and never touch your projects.
Other scripts in `tests/` draw every template, compare two exports or photograph the editor in
its three languages; each one explains itself in its first lines.
