# Contributing to resizephoto.js

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A photo that comes out wrong.** Say which browser and phone you use. Remove private photos and their location before you attach a file. Then add the case to [scripts/browsers.mjs](scripts/browsers.mjs) and fix it.

## How it works

[src/fit.ts](src/fit.ts) calculates sizes, recognizes file types and changes file names.

[src/index.ts](src/index.ts) reads the photo, draws it on a smaller canvas and writes it again. With `maxBytes`, it tries lower qualities first and fewer pixels after that.

## Setup

```sh
git clone https://github.com/ckgiri/resizephoto.js.git
cd resizephoto.js
npm install
npm test
```

Node 22 or newer is recommended for development. `npm run demo` serves the demo page.

The demo page is [docs/index.html](docs/index.html). GitHub Pages serves the `docs` folder. After changes in `src`, run `npm run build:site` and commit the copies in `docs`.

## Checks

`npm run check` runs lint, formatting, types, tests with coverage, and package checks. Run `npm run format` to fix formatting.

`npm run test:browser` tests real browsers. Install them once with `npx playwright-core install chromium firefox webkit`.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then push a tag such as `v1.0.1`. The release workflow publishes to npm and creates the GitHub release.
