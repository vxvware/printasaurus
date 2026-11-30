# Printasaurus

A local-processing web app for turning PDFs into cropped, folded booklets. It supports automatic duplex printers, single-sided printers with manual reinsertion, and ordinary one-sided document export.

Website: [printasaurus.app](https://printasaurus.app). Source: [vxvware/printasaurus](https://github.com/vxvware/printasaurus).

## Run locally

Use Node.js 22.13 or newer (Node 24 LTS recommended) and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The app includes a sample booklet, so no document is needed to try it. `npm run build` produces a static site in `dist/`; `npm run preview` serves that build. Host it at the root of a domain. Production requires no application server or Python installation.

PDFs and images are processed on your device. PDF rendering assets are bundled locally; documents are never sent to an external service. Paper preferences and named printer profiles are stored locally. **Editing sessions are not saved across reloads.** The app requests a browser warning before leaving a session, but browser crashes and forced shutdowns cannot be protected against. Downloading a PDF does not save an editable project.

## Make a booklet

1. Import a PDF, or try the sample. Use **Import** to choose source ranges such as `13-20` or `1-8, 12`.
2. In **Crop margins**, draw a rectangle, resize its corners, or enter margins in millimetres/inches. Drag inside an existing crop to move it; Shift-drag draws a new rectangle. Cropping uses the source orientation; a page's added rotation is applied afterward.
3. Apply the crop to the selected source, a source range, odd/even source pages, or one page. Individual overrides take precedence. Applying to a source does not affect inserted files. Use **Clear source crops & overrides** to start over.
4. In **Arrange pages**, add PDFs or PNG/JPEG images, pick PDF pages, insert blanks, rotate, duplicate, remove, or reorder pages. Set an insert as a front/back cover; an optional blank inside cover keeps content on a right-hand page. Padding is placed before a designated back cover. Moving a cover away from its edge makes it an ordinary page.
5. Choose Letter/A4 paper, print margins, printer type, and optionally smaller folded sections. Generate the PDF and inspect the **actual exported file** in Print sheets. Reading order shows crops and automatic blanks; the sheet map shows ordering before generation.
6. Download and print using matching paper, 100% / Actual size, and one exported PDF page per side. Additional booklet and multi-page layout options in the print dialog must be off.

**Automatic duplex:** landscape, initially short-edge flip. Check with the two-sheet calibration file before printing a book.

The [first duplex booklet guide](https://printasaurus.app/#/guides/duplex-booklet) covers supplies, Chrome and CUPS settings, scaling pitfalls, folding, and stapling. The top navigation opens Guides without reloading or discarding your current booklet. Guide links use hash routes so they can be shared directly on GitHub Pages. The footer uses the VXVware logo from [hadamards.com](https://hadamards.com/vxvware-logo.png), bundled locally.

**Single-sided printer:** print the fronts PDF single-sided, reinsert the stack, then print the backs PDF single-sided. Calibrate front/back rotation and back-stack order, and save reinsertion notes in a printer profile. A profile describes the whole printer/viewer workflow.

**One-sided pages:** portrait reading-order export with one logical page per sheet; no booklet padding or imposition. Explicitly inserted blank pages remain.

Fold multiple sections separately and then assemble/bind them in order. Exporting one section at a time reduces output memory, but still requires parsing the original document.

## Tests

The independent PDF-rendering tests require Poppler's `pdftoppm` and `pdftotext` on PATH. They are test dependencies only. Local browser tests use Chromium at `/usr/bin/chromium`; set `PRINTASAURUS_CHROME` to another compatible Chromium executable if needed. CI installs and uses Playwright's matching Chromium version. Playwright starts/reuses the development server on port 5178 and the production preview on port 5179. Run `npm run build` first.

```sh
npm test
npm run build
npm run test:browser -- tests/browser/workflow.spec.ts
npm run test:browser -- tests/browser/stress.spec.ts
```

`npm run test:all` runs engine tests, a production build, and all browser tests, including the heavier synthetic-scan test. Optional local document benchmarks are skipped unless `PRINTASAURUS_FIXTURE_DIR` points at the legacy document folder:

```sh
PRINTASAURUS_FIXTURE_DIR=/path/to/Printasaurus-legacy npm run test:browser -- tests/browser/real-documents.spec.ts
```

Tests cover crop conversion across PDF rotations/page boxes/coordinate scales, full rendered-image comparisons against independently defined expectations, selectable text, page ordering and blank placement, source ranges and parity, PDF/image insertion, duplex/simplex/one-sided export, printer profiles, cancellation, failure recovery, mobile layout, and local-only network behavior. Real documents stay outside this project; benchmark summaries are recorded in `docs/validation.json`.

## Current limits

- Encrypted PDFs, interactive forms/XFA, and unsupported visible annotations require an unencrypted or flattened copy. These inputs are rejected explicitly rather than silently losing printable content. Ordinary hyperlinks may lose interactivity in print output.
- Resolution estimation covers image inserts and straightforward raster-dominant PDF pages. Tiled scans and complex image groups may be unclassified; review their appearance yourself.
- Memory depends on source structure and browser/device. Section export reduces destination memory, not the source parsing requirement. Large inputs are not guaranteed on low-memory devices.
- Cropping clips visible content; it is not redaction.
- Automated browser verification currently uses Chromium. Firefox/Safari and actual printer folding/reinsertion require additional validation before claiming broad printer/browser certification.
- Direct arXiv fetching, project save/reopen, automatic cropping, text cover design, right-to-left binding, and paper-thickness compensation are later work.

## Source layout

`src/core/geometry.ts` owns crop/placement coordinates; `layout.ts` owns reading-order padding and sheet ordering; `edits.ts` owns crop-rule precedence; `pdf.ts` owns import preflight and vector-preserving PDF export. PDF work runs in `pdf.worker.ts`. `pdf-viewer.ts` and `components/PdfCanvas.tsx` render local previews; `raster-quality.ts` estimates scan resolution. `App.tsx` owns the editing workflow and undo history.

See `PLAN.md` for the revised implementation plan and `plan_review.md` for the original review.

## Deployment

GitHub Pages serves the static build at `https://printasaurus.app`. The
[deployment workflow](.github/workflows/pages.yml) runs the engine tests,
production build, browser workflows, and synthetic-scan test before publishing
updates to `main`. Pull requests run the same checks without publishing. No
Porkbun credentials or application secrets are needed in GitHub Actions.

See [the hosting guide](docs/hosting.md) for DNS, HTTPS, live verification, and
rollback instructions.

## Visual design review

The warmer zine-workshop theme is now on `main`. See
[the design review](docs/design-review.md) for before-and-after screenshots,
validation, and instructions for comparing it with the original baseline.
The fonts and illustrations are bundled locally.
