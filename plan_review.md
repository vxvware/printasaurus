# Review of PLAN.md

Reviewed October 28, 2026, against the legacy `booklet_maker.py` + printer notes and the V2 app's README. Overall verdict: this is a strong plan. The scope cuts are sensible, the phasing puts the riskiest work first, and it directly targets the documented failure modes of the previous versions. The notes below are mostly sharpening, not disagreement.

## What the plan gets right

**Phase 1 "prove the PDF engine" is the correct first move.** The whole product stands on whether a browser PDF writer can clip-and-embed pages with fidelity at realistic file sizes. Putting that test before any UI investment — with an explicit instruction not to fall back to rasterizing — is exactly right.

**The clip-then-embed design contract (section 4) addresses the real V2 failure.** V2's README confirms that crop rectangles "could get lost during booklet conversion" in V1, and V2 fixed it by shelling out to pdfjam's `--trim --clip`. The plan's requirement that export *explicitly clip* embedded content, rather than only setting crop metadata, is the browser-native equivalent of that fix and is correctly stated as a contract rather than an implementation detail. (For the record, pdf-lib's `embedPage` with a bounding box does clip, because the Form XObject's BBox clips content — the cited approach is sound.)

**Booklet ordering as a pure, deterministic, UI-free calculation (section 8).** The legacy script interleaves the imposition sequence with writer calls, rotation flags, and front/back splitting in one loop, which is why its behavior had to be rediscovered per printer. Isolating ordering into a testable function is the single best structural lesson taken from the old code.

**Printer differences handled by calibration, not hardcoded flags.** The old Brother notes (`--flip_front` for the DCP-L2520DW, `--reverse_pairs_front` for the MFC-7360N) are machine-specific incantations. The plan's two-sheet calibration print with large numbers and arrows, saved into a named printer profile, converts folklore into a repeatable procedure. The warning not to copy legacy flags blindly is well placed.

**Honest scope management.** Local files only, session-only persistence (stated to the user), encrypted PDFs rejected with explanation, signatures deferred behind a preset, creep compensation explicitly out of scope. The plan also resists overclaiming — "this review should not claim to automatically detect every clipping problem" is a refreshing sentence to find in a spec.

**The 8-page imposition table is correct** for standard saddle-stitch (front 8,1 / back 2,7; front 6,3 / back 4,5), and the plan correctly notes it is pre-printer-transform.

## Gaps and risks worth addressing

### 1. The PDF.js ↔ pdf-lib coordinate round-trip deserves its own Phase 1 acceptance test

Section 9 mentions handling rotation, existing crop boxes, and nonzero origins, but the sharpest version of this risk is specific: a crop rectangle drawn on a PDF.js-rendered canvas must map *exactly* to pdf-lib's embed bounding box, through two different libraries' coordinate conventions (top-left screen vs. bottom-left PDF, viewport scaling, `/Rotate` values, CropBox offset from MediaBox). This is where subtle one-page-looks-fine-but-page-200-is-shifted bugs live.

Recommendation: make Phase 1 include a golden-file test matrix — all four `/Rotate` values × nonzero MediaBox origin × CropBox ≠ MediaBox — asserting that a known rectangle drawn in screen space lands on known content in the exported PDF. One shared geometry module should own both directions of the conversion; neither the viewer code nor the exporter should do its own math.

### 2. Name the fallback PDF writers now

Phase 1 says "evaluate another writer behind the same module boundary" if `@cantoo/pdf-lib` fails, but doesn't name candidates. Deciding under failure pressure is worse than deciding now. Suggest listing them in the plan with their caveats: `mupdf.js` (very capable, but AGPL — licensing decision required), `pdfcpu` via WASM (Apache-2.0, Go/WASM bundle size), and as a last resort a hybrid where pdf-lib does assembly but a WASM tool does the clipping. Even one sentence per candidate turns a Phase 1 failure from an architecture crisis into a planned branch.

### 3. Memory strategy for large scanned books needs a concrete mitigation, not just measurement

The plan rightly says to measure before promising large-file support, but pdf-lib holds entire documents in memory and has no streaming writer — a 300-page scanned book can plausibly exceed what a browser tab tolerates, especially in Safari. Worth adding one candidate mitigation to the plan so measurement has a next step: per-section export (each signature is an independent PDF, which the simplex and multi-section workflows already want), which bounds peak memory by section size rather than book size. Also note that ArrayBuffers should be transferred (not copied) between the main thread and workers.

### 4. Odd/even crop parity: let the user flip it

Section 3 defines odd/even by source PDF page index, correctly labelled. But the common case for mirrored-margin cropping is a book scan where the PDF index parity doesn't match recto/verso — front matter, a cover page in the scan, or a user-selected range starting mid-chapter all shift it. The plan's own section 1 acknowledges printed labels differ from PDF indices. Rather than making users mentally re-derive which rule to put where, add a one-click "swap odd/even" toggle on the mirrored-crop rule. Cheap to build, and it converts the most likely user error into a one-click fix.

### 5. "Apply to all document pages" vs. inserted pages — the wording will be read two ways

Section 3 says inserted files start uncropped and are affected "only when explicitly selected," while "Apply to all document pages" is the primary action. The intended meaning (all = pages of the original source document) is reasonable, but a user with a cover already inserted may read "all document pages" as the whole booklet. The UI copy should name the source file ("Apply to all 42 pages of thesis.pdf") rather than saying "all," and the plan should state that rule once, normatively.

### 6. Simplex printing lands very late

Simplex two-pass export is in Phase 4, the last phase. But the legacy printer notes show a simplex Brother MFC-7360N was a primary real-world target, and the export itself is cheap once imposition exists (it's the same sheet list split into front/back files with an order/rotation transform — the legacy script did it in a few lines). Consider pulling the basic front/back split export into Phase 2 or 3, leaving only calibration + printer profiles in Phase 4. Otherwise the plan's own most-documented printer can't be used until the final phase.

### 7. Add automated raster comparison of exported PDFs

Section 11 compares the final preview with the downloaded PDF, and section 8 lists Vitest/Playwright, but nothing states how export correctness is asserted *automatically*. Geometry unit tests catch ordering; they don't catch a clipping regression in the writer. Suggest: render exported fixture PDFs (via PDF.js in a test harness) and image-diff against golden rasters for the acceptance cases in section 11. This is the test that would have caught V1's lost-crop bug mechanically.

### 8. Session loss: add a `beforeunload` guard to the first release

"Sessions last until the tab is closed or reloaded; make that clear" is an acceptable scope cut, but an accidental Ctrl-W after 20 minutes of per-page crop overrides is the kind of loss that makes users abandon a tool. A `beforeunload` warning when unexported edits exist is a few lines and should be a first-release requirement, independent of the deferred save/reopen feature.

## Smaller notes

- **Upscaling warning for scanned PDFs, not just image covers.** Section 5 warns on low-resolution *images* at final printed size; section 4's "proportional scaling that enlarges" applies the same risk to scanned PDF pages, which get no warning. Extend the resolution check to raster-dominant source pages scaled past ~1.5×.
- **Acceptance cases: add a range not starting at page 1.** Section 11's input sizes (1/4/5/8) are good, but a range like pages 13–20 of a larger document exercises the start-offset arithmetic (the legacy script's `start_page - 1 + page_number` mapping is exactly where such bugs live) and the odd/even parity interaction from point 4 above.
- **Printer profile schema: enumerate the degrees of freedom.** Section 8 lists "printer profile" in the project model; the legacy flags tell you the actual DOF: back-stack order (same/reversed), back rotation (0°/180°), front rotation, and reinsertion orientation. Naming these four fields in the plan makes the calibration print's job precise: it exists to determine these values.
- **Phase 2 says "duplex export" — confirm it includes the one-sided document export or not.** Section 7's one-sided mode appears only in Phase 4; it's arguably simpler than booklet export and useful standalone, so its placement is worth a deliberate decision rather than an accident of listing.
- **Minor:** section 8's processing sequence is good enough to be the module diagram — consider requiring that module names in the repo match those seven stages one-to-one, so the architecture stays legible as code accumulates.

## Bottom line

Approve with revisions. Nothing here blocks starting Phase 1. The two changes I'd insist on before implementation: the explicit coordinate round-trip test matrix in Phase 1 (point 1), and named fallback writers (point 2) — both convert the plan's biggest open risk from "we'll see" into a measurable gate with a prepared exit. The rest (simplex timing, odd/even toggle, raster-diff tests, beforeunload guard) are cheap adjustments that mostly protect the first release's usability on the printers this project was actually born from.
