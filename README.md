<p align="center">
  <img src="docs/images/icon.svg" width="88" alt="">
</p>

<h1 align="center">Sliced Bread Studio</h1>

<p align="center">
  <strong>A free, open source App Store screenshot editor for you and your AI agent.</strong><br>
  Design one long canvas. Slice it into screenshots, in every language.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.1.0-1e8e4a?style=flat-square" alt="Version 0.1.0">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1e8e4a?style=flat-square" alt="MIT license"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node.js-22%2B-1e8e4a?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22 or later"></a>
  <img src="https://img.shields.io/badge/macOS-only-1e8e4a?style=flat-square&logo=apple&logoColor=white" alt="macOS only">
  <a href="#under-the-hood-an-mcp-server"><img src="https://img.shields.io/badge/MCP-25_tools-1e8e4a?style=flat-square&logo=modelcontextprotocol&logoColor=white" alt="MCP server with 25 tools"></a>
</p>

<p align="center">
  <a href="#ask-and-it-gets-to-work">With an agent</a> ·
  <a href="#one-design-every-language">Languages</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-editor">Editor</a> ·
  <a href="#limits">Limits</a>
</p>

![Five screenshots over one mountain panorama that goes from dawn to night](docs/images/panorama.png)

You finished the app. What is left is the store page: the same few screens, photographed again in
every language, framed, titled, checked and exported. Hand that part to Claude Code or Codex.

## Ask, and it gets to work

Open your agent in your app's folder and say:

> Make the App Store screenshots of this app with Sliced Bread Studio.

1. **It reads your app** to learn what it does, who it is for, which languages it speaks and what it
   looks like. Then it asks you once about languages, style and screens. Prefer no questions? Add
   "do it all yourself".
2. **It takes the pictures.** It builds the app, opens it in its own iOS simulator and walks through the
   screens, once per language, with a clean install and 9:41 on the clock. Your Xcode project is not
   touched.
3. **It designs the set:** titles, phones, backgrounds, and the details worth pulling out of the screen.
4. **It looks at the result.** The agent sees every image in every language, and the first three at the
   size people see in search. It fixes what is off, then exports.

![A request to add four languages, the tools the agent called, and three of the finished screenshots](docs/images/agent.png)

The set above gained four languages this way. Then you open the same project in the browser and move
whatever you like. You and the agent can work on it at the same time.

## One design, every language

Five screenshots in six languages are thirty images. Change your mind about the background and you
have thirty to make again. Here you change it once.

![The same screenshot in English, Italian, German, French, Spanish and Japanese: title, app screen and enlarged card are all translated](docs/images/languages.png)

- **The layout is shared.** Phones, colors and positions belong to the design, not to a language.
- **The screens are real.** Each language shows your app running in that language, not a translated
  title above an English screen.
- **Details stay the right ones.** An enlarged card is tied to that element of your app, so each language
  shows its own, even where a longer name pushes it further down. Look at the Italian one.
- **Exceptions stay small.** If one language needs a smaller title or a card a little lower, adjust it
  there. The others do not move.
- **Mistakes get caught:** a missing capture, the same screen used for two languages, a title left
  untranslated, text that no longer fits.

Your agent writes the translations, and you can correct any of them in the editor.

## Any style you want

Start from one of 13 templates, from a blank canvas, or let your agent design something new. The panorama
at the top and the two sets below are only examples, all made for the same sample app, *Altavia*. You will
find them in [`projects`](projects), ready to open and edit.

![Five poster-like screenshots in solid colors with huge titles](docs/images/poster.png)

![Five dark screenshots in dark mode, with seventies stripes in ember tones running through them](docs/images/retro.png)

## Quick start

You need macOS, [Node.js 22 or later](https://nodejs.org), Google Chrome and, to capture an iOS app
automatically, Xcode.

```bash
git clone https://github.com/ValerioPapi/slicedbread.git
```

```bash
cd slicedbread && npm --prefix studio install
```

Then connect your agent, from the same folder.

**Claude Code**

```bash
claude mcp add --scope user slicedbread -- npm --silent --prefix "$PWD/studio" run mcp
```

**Codex**

```bash
codex mcp add slicedbread -- npm --silent --prefix "$PWD/studio" run mcp
```

<details>
<summary>Any other MCP client</summary>

Command `npm`, transport stdio, with these arguments:

```text
--silent --prefix /path/to/slicedbread/studio run mcp
```

</details>

Restart the agent in your app's folder and ask for your screenshots.

**No agent?** Start the editor and open <http://127.0.0.1:4517>:

```bash
npm --prefix studio start
```

## The editor

![The editor: six languages, images and layers on the left, the canvas in the middle, the inspector on the right](docs/images/editor.png)

- **One continuous canvas.** A phone, a landscape or a title can run from one image into the next.
- **Pieces that leave the phone.** Lift a card or a button off the screen, enlarge it, give it a shadow.
- **Tilted phones and Apple Watch**, with cases and bands.
- **13 templates** to start from, and any set of yours can become another.
- **Checks before export.** Clipped text, titles too small for search results, and contrast measured on
  the pixels actually behind each word.
- **Ready for App Store Connect.** PNGs for iPhone 6.9″, 6.5″, 6.3″ or iPad 13″, in one folder per
  language, plus a zip.

The editor speaks English, Italian and Spanish.

## Under the hood: an MCP server

The agent does not click around a web page. It gets 25 tools that work on the same project as the editor:
capture and import screens, write texts per language, move elements, render, check, export. It also gets a
[design guide](studio/mcp/guide.md) that covers what makes a good store screenshot, what to ask you, and
one firm rule: never invent ratings, numbers, reviews or awards.

It all speaks the [Model Context Protocol](https://modelcontextprotocol.io), so other MCP clients can use
it too.

## Limits

- macOS and iOS only: no Android phones or Google Play formats.
- Automatic capture is tested on iPhone 6.9″. Screens behind a login need your help.
- So far it has been tried with Claude Code. The Codex setup is ready but not tested yet.
- Layouts are not mirrored for right-to-left languages.
- It does not upload to App Store Connect, and it does not generate pictures. You can add your own, and
  it can remove their background.

## Privacy

The tool runs on your Mac, listens only on `127.0.0.1`, and needs no account or API key. Your projects are
plain folders in `projects/`, ignored by git. If you use an AI agent, what it reads goes to its provider,
as with any other work you give it.

## More

- [`demo-ios`](demo-ios): the sample app, in six languages, and its capture plan.
- [`docs/internals.md`](docs/internals.md): how it is built, tests, contributing.

Released under the [MIT license](LICENSE). Not affiliated with Apple.
