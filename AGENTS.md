# Sliced Bread Studio

Local tool that makes App Store screenshots: one continuous canvas cut into images,
layout shared by all languages, texts and app captures per language. A person uses it in
the browser editor; an agent (Claude Code, Codex, any MCP client) uses the same projects
through a local MCP server. Both can work at the same time. Nothing leaves the Mac.

Needs macOS, Node 22 or later, Google Chrome. Xcode only to capture an iOS app
automatically. Android is not supported.

## Using it (the user wants screenshots of their app)

1. If the MCP tools of `slicedbread` are available, call `get_design_guide` and
   follow it. That guide is the single source for the process: how to start, what to ask,
   how to capture the app, how to verify.
2. If they are not available, connect them. Replace `/ABS/PATH` with this folder:

   ```sh
   npm --prefix "/ABS/PATH/studio" install
   # Claude Code
   claude mcp add --scope user slicedbread -- npm --silent --prefix "/ABS/PATH/studio" run mcp
   # Codex
   codex mcp add slicedbread -- npm --silent --prefix "/ABS/PATH/studio" run mcp
   ```

   These commands change the user's own configuration: say so before running them. Then
   the user restarts the agent **in the folder of their app**, and asks:
   "Make the App Store screenshots of this app with Sliced Bread Studio".
   Opening the agent in this folder also works: `.mcp.json` (Claude Code) and
   `.codex/config.toml` (Codex, in a trusted folder) are ready. Then give it the path of the app.
3. Any other MCP client: command `npm`, arguments
   `--silent --prefix /ABS/PATH/studio run mcp`, transport stdio.
4. By hand: `npm --prefix studio start`, then http://127.0.0.1:4517

Don't edit `projects/*/project.json` by hand while the service runs: use the MCP tools.
Never write invented ratings, numbers, reviews or awards in a screenshot.

## Developing it (the user wants to change this tool)

- `studio/shared`: model, operations, checks, templates (used by editor, service and MCP).
  `studio/server`: local HTTP service, storage, rendering with Chrome.
  `studio/src`: React editor. `studio/mcp`: MCP server and `guide.md`.
  `studio/capture-ios` and `studio/tools/capture-ios.ts`: capture of any iOS app.
  `demo-ios`: Altavia, the sample app, with its capture plan. `projects`: user data, never delete or
  rewrite it; git tracks only the three `altavia-*` examples. More in `docs/internals.md`.
- This is a public repository for people all over the world: write everything in English. Code,
  identifiers, comments, test names, docs, commit messages. Italian belongs here only as a language
  of the editor and in the translated example screenshots.
- Every change goes through `applyOps` in `shared/ops.ts`, so editor and agents behave the same.
- Interface texts are written in English inside `t()`: a new text also needs its Italian and Spanish
  translations in `studio/shared/locales`, keyed by the English phrase.
- Verify, from `studio`: `npm run typecheck`, `npm test`, and
  `npx tsx tests/mcp-smoke.ts` and `npx tsx tests/agent-smoke.ts` for MCP changes. After changing
  `src` or `shared`: `npm run build`, then restart the service.
- Changing a tool or the process: update `studio/mcp/guide.md` in the same change.
