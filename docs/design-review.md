# Printasaurus: a little paper workshop

Merged into `main` on November 17, 2026. The review branch
`design/playful-zine` is retained.

The app now uses warm paper colors, dark ink outlines, yellow action buttons,
mint and lavender accents, and an original dinosaur reading a book. The aim is
the welcoming spirit of an independent zine, inspired by the warmth of
[Wizard Zines](https://wizardzines.com/), with artwork and a layout made for
Printasaurus.

## What changed

- A more expressive welcome page with a book-cover illustration, a prominent
  sample-booklet button, and three short explanations of the process.
- The same palette and typography throughout import, crop, arrangement,
  printing, dialogs, and notifications. Most small interface labels are a
  little larger, with stronger selected states and button outlines.
- Responsive layouts retain the illustration on phones. The workflow switches
  to stacked number/label buttons on the narrowest screens.
- Fraunces headings and Nunito Sans interface text are served from local font
  files. The two font files total about 64 KB; their OFL licenses are included.
- Keyboard focus indicators and reduced-motion preferences are preserved.

This is a presentation change. The PDF engine, source files, crop coordinates,
page ordering, export settings, and printer-profile behavior are unchanged.
The sample document also stays the same, so it is useful for comparison.

## Preview

From the app folder:

```sh
git switch main
npm run dev
```

Open the local URL printed by Vite, then choose **Try a sample booklet** to
review the editor without importing a file. Visit all four workflow steps and
generate a sample PDF to see the output preview.

There was no Git repository in this directory when this work began. The
existing app was saved as baseline commit `310031f` before any design
edits. To compare source changes:

```sh
git diff 310031f..main
```

To run the original design, stop the dev server, run
`git switch --detach 310031f`, and run `npm run dev` again. Return to the
current theme with `git switch main`. If using
`npm run preview` instead, rebuild after switching branches: `dist/` is an
ignored build artifact and does not change with Git checkout.

The merge is local; the app has not been published.

## Screenshots

Captured in Chromium on November 16, 2026. Desktop screenshots are 1440 pixels
wide; the mobile welcome screenshot is 390 pixels wide.

| Original welcome | New welcome |
| --- | --- |
| ![Original welcome](design-review/before-desktop.png) | ![New welcome](design-review/after-desktop.png) |

![Crop workspace](design-review/after-editor.png)

Other views: [arrange pages](design-review/after-arrange.png),
[generated PDF preview](design-review/after-export.png), and
[mobile welcome](design-review/after-mobile.png).

## Verification

- `npm test`: all 52 engine tests passed.
- `npm run build`: TypeScript and production build passed.
- `npm run test:browser -- tests/browser/workflow.spec.ts tests/browser/production.spec.ts`:
  all 9 tests passed, including crop dragging, undo/redo, PDF/image inserts,
  duplex/simplex/one-sided downloads, printer profiles, keyboard dialogs,
  mobile overflow, and local-only network requests.
- Browser inspection checked welcome-page widths from 320 to 1440 pixels,
  all editor steps at those widths, and generated output at 320 pixels.
  A narrow-screen workflow overflow found during inspection was fixed.
- The reduced-motion check confirms that button transitions are disabled.

Physical printing and Firefox/Safari behavior were not revalidated for this
visual change. The existing large-document stress tests were not rerun.

## Assets

The reading dinosaur is original SVG artwork in
`src/components/BookBuddy.tsx`. No artwork or fonts are fetched remotely at
runtime. Font provenance and licenses are in `public/fonts/README.md`.
