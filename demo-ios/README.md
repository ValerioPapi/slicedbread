# Altavia, the sample app

A small fictional SwiftUI app (iOS 18+): five day hikes in the Dolomites, in English,
Italian, German, French, Spanish and Japanese. Its data is fixed and local, so captures are always the same. The three example
projects in [`projects`](../projects) are made with it.

Build it and capture every screen in all six languages:

```bash
xcodebuild -project demo-ios/DemoApp.xcodeproj -scheme DemoApp -destination 'generic/platform=iOS Simulator' -derivedDataPath demo-ios/build/DerivedData build
npm --silent --prefix studio run capture -- "$PWD/demo-ios/screenshots.plan.json" --out "$PWD/demo-ios/build/captures"
```

[`screenshots.plan.json`](screenshots.plan.json) is a complete capture plan: open a trail, wait
for it, take the picture, go back. [`screenshots-dark.plan.json`](screenshots-dark.plan.json) is the
same plan in dark mode, in English and Italian, used by the Altavia Retro project. Each PNG comes with a JSON file of anchors, the boxes of
the elements that have an accessibility identifier.

`captures/` holds two older screens (`list`, `detail`) used by the starting templates and by the tests.
