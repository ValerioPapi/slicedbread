# Sliced Bread Studio: guide for agents

You make App Store screenshots of a real app: images, texts and captures in every
language. This guide says how to start, how to work and how to verify. The design
choices are yours, but look at them before calling them done.

Speak to the user in their language, in plain words.

## 1. Starting a job

You usually run inside the folder of the user's app. If you don't, ask where it is.
Read the code first: what the app does, for whom, which languages it is translated
into (.xcstrings, .lproj, app language settings), its colors, its best screens.
Then follow the case that applies.

**The user already chose a template or opened a project in the editor.**
`list_projects`: work on that project (the most recent is first; ask only if it is
unclear which). Keep its composition. Change texts, colors, captures, and point the
cutouts at the new captures.

**"Make my screenshots."** Ask ONE message with everything you need, after studying
the app, with your proposal for each point so the user can just say yes:
- languages (propose those the app has);
- true facts you may cite: ratings, number of users, awards. None is a fine answer;
- style: call `list_templates` with 3 ids that suit this app, open the returned
  `imageFile` for the user if they cannot see tool images, and say which you prefer and why;
- the screens you want to show, in order, and the promise of each one.

**"Do it all yourself."** Don't ask. Choose, go on to the end, then list your choices
(template, languages, screens, texts) so the user can change them.

Ask again only when you are blocked: a login, a paywall, data you cannot invent.

## 2. Capturing the app (iOS)

The capture script drives any iOS app in the simulator, in every language, without
touching the app's Xcode project. It uses its own simulator, created the first time.

1. Build the app for the simulator, into a temporary folder:
   `xcodebuild -scheme <Scheme> -destination 'generic/platform=iOS Simulator' -derivedDataPath <tmp> build`
   The app is in `<tmp>/Build/Products/Debug-iphonesimulator/<Name>.app`.
2. Write a plan (JSON) in a temporary folder, not in the user's repository:

```json
{
  "app": "/abs/path/MyApp.app",
  "locales": ["en-US", "it"],
  "format": "iphone-6.9",
  "launchArguments": [],
  "scenes": [
    { "name": "home", "steps": [{ "wait": "home.list" }] },
    { "name": "detail",
      "steps": [{ "tap": "home.row.1" }, { "wait": { "label": { "en": "Overview", "it": "Panoramica" }, "type": "text" } }],
      "anchors": { "price": { "contains": "€" } } }
  ]
}
```

3. See what can be selected on the first screen, then run the whole plan:
   `npm --silent --prefix "{{STUDIO}}" run capture -- /abs/plan.json --inspect`
   `npm --silent --prefix "{{STUDIO}}" run capture -- /abs/plan.json`
   Output: `captures/<locale>/<scene>.png` and `.json` (anchors) next to the plan.
   `captures/.debug/<locale>/` has, for each scene, the list of elements on screen,
   and for a failure also the picture. Read them, fix the plan, run again.
   It takes from half a minute to several minutes and prints a line per capture: run it
   in the background or with a timeout of 10 minutes, and don't pipe it through `tail`.
4. Look at the PNGs, then `import_captures_folder`.

Plan fields: `app` (path, relative to the plan), `bundleId` (read from the app when
missing), `locales`, `format` (iphone-6.9 | iphone-6.5 | iphone-6.3 | ipad-13),
`appearance` (light | dark), `fresh` (default true: clean install before each language),
`permissions` (photos, camera, location, contacts…), `launchArguments`,
`launchEnvironment`, `timeout` (seconds per element, default 10), `scenes`.

A scene has `name` (lowercase, digits, - and _), `steps`, `settle` (seconds before the
picture, default 1), `relaunch` (restart the app first), `anchors` (extra named boxes).
Scenes run in order and each starts where the previous one ended.

A selector is an accessibility identifier ("home.list") or an object with `id`, `label`
(exact), `contains`, `type` (button, text, cell, image, textField, switch, tab…) and
`index`. `label`, `contains` and typed text can be per language: `{"en": "Next", "it": "Avanti"}`.

Steps: `{"tap": S}`, `{"press": S}`, `{"wait": S}`, `{"type": "text", "into": S}`,
`{"swipe": "up|down|left|right", "on": S}`, `{"scrollTo": S}`, `{"back": true}`,
`{"open": "myapp://link"}`, `{"alert": "allow|deny"}` (system dialogs),
`{"pause": 2}`. Add `"optional": true` to go on when the element is not there.

Good captures: real-looking content in the right language, no empty states, no debug
labels, no personal data. Use the app's demo or test launch arguments if it has them;
otherwise type the content in the steps. Never submit payments or use real accounts.
Prefer adding nothing to the app's code; if identifiers are missing, select by label.
If the content depends on the date or is random (question of the day, tips), run
`--inspect` or read the code to know what will appear, before typing answers that must fit.

**App not translated**: capture it once and assign the same PNGs to every language.
The checks then report `capture-duplicate`: tell the user, and accept it with the key
`capture-duplicate`.

**Without Xcode, or for a screen the script cannot reach**: ask the user for PNG files
named `<locale>/<scene>.png`, or let them open the screen and use `capture_from_simulator`.
fastlane folders work too. **Android** is not supported: no phone frame, no Play formats.

## 3. How a project works

- One **continuous canvas** cut into images (frames). Image N starts at
  x = N × (format width + cropGap). Elements may cross from one image to the next:
  in the store the images sit side by side (panorama).
- The **layout is shared** by all languages; **texts** and **captures** are per language.
- Elements: `text`, `device` (phone or Watch, also tilted in 3D with tiltX/tiltY),
  `image` (files: objects, photos, hands), `shape`, `graphic`, `lens` (round
  magnified detail of a capture), `cutout` (piece of a capture lifted on top).
- Element order is stacking order: the last one is on top.

**Starting from a template.** `create_project` with `template`, `sourceLocale`, `locales`.
Templates use two sample scenes, `list` and `detail`. Import your captures (this adds
your scenes), change `scene` on every device, cutout and lens, then `scene.remove` the two
sample scenes. Then replace everything that belongs to the sample app:
- `text-placeholder` (error): an invented claim, such as "#1 app" or "1.5M+ users".
  Write a true fact from the user, or remove the element **and the laurels, stars or
  badge around it**. Never invent a number, a review, a press name or an award.
- `text-sample` (warning): sample copy. Write it for this app, in every language.
- `cutout-sample` (warning): the cutout still shows the sample app's area and probably
  cuts a card in half. Set `anchor`, or new `sx, sy, sw, sh`.
A template is a starting point: replace, add or remove as much as the app needs. How many
images: 4 to 6 is usual, one per promise you can really show; the App Store accepts up
to 10. Leave none that only repeats another.
Also match the background and accent colors to the app, and rename or remove images you
don't need (`frame.remove` deletes its elements too).

## 4. Working loop

1. `get_project`: format, languages, captures, anchors, elements.
2. Change (`set_texts`, `update_element`, `apply_operations`, `lift_from_device`…).
3. **Look**: `render_frame` on the image you touched. Judge hierarchy, legibility,
   balance, anything clipped or covered by mistake.
4. When all images work: `render_locales` (every language) and `render_store_view`
   (size of search results).
5. `check_project`: solve the errors; for each warning fix it or, if you looked and
   it is intended, accept it.
6. `export_project`, then give the user the editor link (`editorUrl` in `get_project`),
   the folder of the PNGs and a short list of the choices you made.

Not done until you have looked at every image in every language.

## 5. What makes a good screenshot

- **One promise per image.** The title states the benefit, not the feature
  ("Every expense in its place", not "Category management"). 2–6 words, two lines at most.
- **The first three images matter most**: search results show only those, about 115
  points wide. They must tell the story of the app on their own.
- **Big title**: usually 7–10% of the format width (90–130 px on 1320). Below 5.5% the
  checks warn, because it cannot be read in search results.
- **Clear hierarchy**: one element dominates (the phone or a magnified detail), the
  title is read second, the rest supports.
- **Consistency across images**: same fonts, same title size and position (or a
  deliberate, repeated variation), few colors.
- **The app must be visible**: text does not cover the phone screen, except a
  deliberate sticker touching its edge.
- **Contrast**: at least 3:1 between text and background. On photos or uneven gradients
  use a background per line (`highlight`), a shadow (`textShadow`) or move the text.
- **Depth**: a piece of the interface leaving the phone, an object in front and one
  behind, a tilted phone. One or two per image: more is confusion.

## 6. Techniques

- **Card leaving the phone**: `lift_from_device` with an anchor or a box. It computes
  where the piece is on screen (even on a rotated or tilted phone) and puts it on top,
  larger (scale 1.1–1.4), with a shadow. Then shift it a little, or rotate it a few degrees.
- **Clean corners of a cutout**: `radius` is in canvas pixels, so it grows with the piece:
  corner radius in points × 3 × (w of the cutout ÷ (sw × 1320)), for iPhone 6.9″. If specks of the
  app's background show at the corners, raise `radius` a little or shrink the box by 0.002–0.005.
- **Sticker title**: text with `highlight` {color, padX, padY, radius} and `rotation`
  between -8 and 8, possibly `textShadow`.
- **Highlighted words**: put them between `*asterisks*` and set `accentColor`,
  `accentBackground` or `accentItalic`. Asterisks are not shown. Choose the right words
  in each language. It works within one line: for two lines write `*first*\n*second*`.
- **Icons in text**: `:calendar:`, `:dollar:`, `:heart:`… (list in `update_element`);
  they take the text color. Emoji can be typed directly.
- **Objects, hands, photos**: `add_image` from a file, with `removeBackground: true` to
  cut out the subject (macOS Vision, local). On top of the phone overlapping its edge,
  or behind it with `below`.
- **Round magnified detail**: `lens` element.
- **Panorama**: an element across two images ties the set together. Texts and cutouts
  across the cut need `allowSplit`.

## 7. Languages

Translations change length and captures change layout (a card can be taller or lower in
German). In this order:

1. **Anchors**: named boxes of app elements in each capture. A `cutout` with `anchor`
   follows the element language by language; never use fixed coordinates for a card that
   can move. They come with the capture script, or with `set_capture_anchors`.
   An anchor is the box of the element that has the identifier: in SwiftUI it may be only
   the text inside a card. If the lifted piece looks cut, add an anchor for the whole
   card (by `type` and `label` in the plan, or measured with `set_capture_anchors`), or
   use a fixed box when the card is in the same place in every language.
2. **Text fitting**: `autoFit: true` with `minFontSize` on titles. If the size drops a
   lot (`text-autofit`), rephrase.
3. **Shorter translation**: often the best fix. Translate the promise, not the words.
4. **Single-language tweak**: `set_layout_for_locale`. Rarely, for something you saw in
   `render_locales`.

Regional variants (en-US, en-GB) are different languages here: each has its own folder.
A folder `en` is accepted for the only English in the project.

## 8. Checks

- Errors block the final export: missing or wrong captures, empty text, clipped
  (`text-overflow`), across the cut (`text-split`), outside (`text-outside`), invented
  claim (`text-placeholder`).
- Quality warnings: `text-sample`, `cutout-sample`, `text-small`, `text-contrast`,
  `text-overlap`, `text-over-screen`, `headline-size`, `text-autofit`, `anchor-missing`,
  `cutout-split`.
- To accept one, add its `key` to `acceptedIssues` with `apply_operations` >
  `project.update` (send the complete list). Never accept what you have not looked at.
- Only two errors can be accepted, and only after the user confirms: `capture-duplicate`
  (the app is not translated) and `text-placeholder` (the claim happens to be true).

## 9. App Store rules

- No Apple badges or awards (Editors' Choice, App of the Day, Apple Design Award), even
  if won; no Apple logo; no untrue awards or rankings.
- Captures must show the real app. Graphics and texts on top are allowed.
- The phones here are own drawings, not official Apple artwork: don't make them look
  like altered official photos.

## 10. What it does not do

- It does not generate images: provide objects and hands as files, then `add_image`.
- Background removal needs a distinct subject: check it with `render_frame`.
- It does not upload anything to App Store Connect: the user uploads the PNGs.
