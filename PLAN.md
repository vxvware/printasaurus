**Printasaurus V3 — product and implementation plan**

Planning date: October 27, 2026. Revised October 28, 2026 after plan_review.md. Implementation is authorized; the requirements and release gates below guide the build.

Build a browser-based app that turns a PDF into a printable, folded booklet through one visual workflow. The main interaction is: choose a representative page, draw the area to keep, apply it across the document, add any covers or extra pages, and download the booklet.

The legacy script and V2 documentation inform this plan. They show why reliable crop preservation, visible page ordering, and understandable printer settings matter. V2 specifically documents crops getting lost during booklet conversion; preventing that is a core acceptance requirement.

1. **A simple workspace with four steps**

   **Import → Crop → Arrange → Preview & print**

   Keep these steps inside one workspace so the user can move backward without losing changes. Use a thumbnail strip on the left, a large page or sheet preview in the middle, and controls for the current step on the right. Keep advanced settings collapsed initially.

   The common path should require only importing a PDF, choosing a crop, selecting paper size, and exporting. Covers and extra pages are optional. Provide undo/redo, reset crop, zoom, and keyboard-accessible numeric controls throughout editing.

   Always distinguish the original PDF page number, its position in the assembled booklet, and the physical sheet number. A useful label is “Source page 12 · Booklet page 14.” Printed page labels inside a book may differ from PDF page indices.

2. **Import and page selection**

   Accept a local PDF by drag-and-drop or file picker. Show its filename, page count, dimensions, and thumbnails. Let the user include the whole document or a page range, which is useful for printing one chapter.

   Support ordinary text PDFs and scanned PDFs. Scans can be cropped and arranged, but remain images. Preserve the source files unchanged; store edits as instructions that reference their pages.

   Start with local files, including papers downloaded from arXiv. Direct arXiv links can come later, with a separate decision about remote fetching and any server component. Local import keeps the first release straightforward and private.

3. **Crop one page and apply it across the document**

   Let the user navigate to any representative page and drag a resizable rectangle around the content to keep. Shade the discarded margins. Show top, bottom, left, and right measurements, with numeric adjustment in millimetres or inches alongside dragging.

   Make **Apply to all included pages from [filename]** the primary action; this always means the selected source file, not inserted files or the entire assembled booklet. Also support the current page, a selected range, and separate odd/even source-page rules for books with mirrored margins. Allow individual overrides for unusual diagrams or chapter openings. Priority should be individual override, range/odd-even rule, then document default; conflicting edits within a level replace the previous rule visibly.

   Crop rules follow the original source pages when pages are reordered or covers are inserted. Odd/even refers to the original source PDF page index and is labelled accordingly; selecting a page range does not reset parity. Provide a swap odd/even crops action and adjacent-page previews. Newly inserted files start uncropped and are affected only when explicitly selected.

   Store the crop relative to the upright, visible source page, independent of screen zoom. Use proportional coordinates for applying a rectangle across differently sized pages; flag mixed page sizes and show their results before export. Numeric measurements describe the selected reference page. Offer “same physical margins” as an advanced alternative if needed after user testing.

   Show a contact sheet of cropped pages, including first, middle, last, and unusual-size pages, so the user can catch clipped page numbers, headers, or figures. This review should not claim to automatically detect every clipping problem.

4. **Separate source cropping from printed margins**

   Cropping removes unwanted whitespace from the source. Printed margins control the distance between the remaining content and the physical paper edges or fold. Expose these as separate controls with a live sheet preview.

   Offer US Letter and A4 initially: landscape sheets fold into half-Letter and A5 pages respectively. Default to left-to-right reading, centred placement, and proportional scaling that enlarges the cropped area to fit the available space without stretching.

   Provide adjustable outer safety margins and an inner margin near the fold. Start with a conservative 5 mm safety margin as a preset, allow adjustment, and verify it using the user's printer. Show the resulting page size and scale; differing aspect ratios may leave some whitespace even after cropping.

   The export must explicitly clip each embedded page to its chosen rectangle, then scale and position that clipped content on the sheet. Merely changing a page's crop metadata is insufficient as the design contract. PDF-LIB exposes page embedding with clipping bounds, making this a suitable approach to validate. [PDF-LIB embedding API](https://pdf-lib.js.org/docs/api/classes/pdfdocument#embedpage).

5. **Optional title pages, covers, and custom inserts**

   An **Add pages** action accepts PNG/JPEG images or another PDF. Each image becomes one booklet page; a PDF opens a page picker for importing one, several, or all of its pages.

   Let users place these pages at the beginning, end, or between existing pages. Provide thumbnail reordering, move-before/move-after controls, removal, rotation, and insertion of a blank page. This also allows replacing an existing cover by removing it and adding a new one.

   A front-cover shortcut places the selected image or PDF page first. An optional blank inside cover lets the main content start on a right-hand page. A back-cover shortcut keeps that page last, with any required padding blanks placed before it.

   Images default to fitting inside the printable area without distortion. Offer fill-and-crop with a preview and a low-resolution warning based on effective pixels per printed inch. Apply this assessment to raster-dominant PDF pages where image resolution can be determined, without claiming a fixed enlargement factor predicts quality. Covers have their own crop and placement settings.

   An uploaded title page satisfies the first release. A built-in text-and-image cover designer can be added later.

6. **Correct booklet layout for papers and books**

   First assemble pages in normal reading order. Then add required blanks and arrange pages onto the fronts and backs of physical sheets. Each sheet holds four booklet pages: two on each side. This is the standard folded-booklet model. [Adobe booklet guidance](https://helpx.adobe.com/in/acrobat/kb/print-booklets-acrobat-reader.html).

   For an eight-page booklet, the layout should be:

   | Physical sheet | Front, left → right | Back, left → right |
   | --- | --- | --- |
   | Outer sheet | 8, 1 | 2, 7 |
   | Inner sheet | 6, 3 | 4, 5 |

   These are page placements in the app's standard sheet orientation; printer-specific rotations and output ordering are handled afterward.

   Support **one folded booklet** for short documents and **multiple folded sections** for longer books. These sections are commonly called signatures. Let users choose sheets per section, with four sheets / sixteen pages as an initial preset. Each section is ordered independently and padded to a multiple of four pages; the last section need not be filled to the maximum capacity.

   Explain that separate sections are folded individually and then assembled or bound. Show section boundaries, sheet counts, and inserted blanks before export. Suggest sections when a single booklet becomes bulky without claiming a universal thickness limit.

   Padding follows explicit rules: after ordinary content, before a designated back cover, and within the relevant section. Every automatic blank appears in the reading-order preview with its reason. Recalculate padding whenever pages are added or removed.

7. **A print workflow that resolves printer differences**

   Provide two previews: **Reading order**, for checking the assembled document, and **Print sheets**, for inspecting each sheet's front and back. Include fold guides and page labels in the interface without adding them to the normal exported PDF.

   Make both printer types first-class options: **Automatic duplex** and **Simplex (single-sided printer)**. Automatic-duplex export produces one PDF, ordered sheet 1 front/back, sheet 2 front/back, and so on. Simplex booklet printing uses two passes: export separate front and back PDFs, print the fronts, reinsert the stack, then print the backs using instructions based on a saved printer profile. For multiple sections, make section-by-section printing available to simplify assembly.

   Also offer **One-sided pages** for users who want no second printing pass: export the assembled, cropped document in reading order, one logical page per physical sheet, fitted to the selected paper and margins, with portrait orientation by default. Label this as a regular document export because it does not produce a conventional folded booklet. Booklet imposition and multiple-of-four padding do not apply to this mode; deliberately inserted blank pages remain.

   For booklet output, the print checklist specifies matching paper size, landscape orientation, actual size / 100%, and one exported PDF page per sheet side. The PDF already contains the booklet arrangement, so the print dialog's booklet and extra pages-per-sheet options must remain off. One-sided document output uses its selected orientation and single-sided printing instead.

   Use short-edge duplex flipping as the initial setting for the standard landscape output, then verify it with a calibration print. Include a two-sheet test with large numbers and direction arrows: two sheets reveal both orientation and stack-order problems. Save successful settings under a user-named printer profile: back-stack order (same/reversed), front rotation (0/180 degrees), back rotation (0/180 degrees), and written reinsertion orientation. Profiles describe the complete printer/viewer workflow, not just a printer model.

   The old Brother printer notes are useful test cases, but their flags should not be copied blindly into the new layout engine. The browser generates the PDF and instructions; the user still chooses the settings in the printer dialog.

8. **Recommended technical architecture**

   Use a TypeScript browser app with local document processing and static hosting. This removes the runtime dependency on Python, TeX/pdfjam, ImageMagick, and pdftk.

   | Part | Proposed choice | Purpose |
   | --- | --- | --- |
   | Interface | React + TypeScript | Workspace, crop controls, thumbnails, page arrangement |
   | Build and hosting | Vite; static deployment | Small application setup without an application server |
   | PDF display | Mozilla PDF.js | Source rendering and final PDF preview |
   | PDF creation | Evaluate `@cantoo/pdf-lib` first | Clip/embed PDF pages, add images, create sheet PDFs |
   | Background work | Web Workers | Keep document processing from blocking editing |
   | Project state | Typed edit instructions | Reversible changes and repeatable exports |
   | Validation | Vitest + Playwright, plus real print tests | Geometry, ordering, browser workflows, physical output |

   PDF.js documents the viewport transforms needed to reconcile rotation, zoom, and PDF versus screen coordinates. Vite supports static deployment and worker integration. The Cantoo fork describes itself as actively maintained and compatible with the original PDF-LIB API; treat it as a candidate until compatibility tests pass. [PDF.js examples](https://mozilla.github.io/pdf.js/examples/), [Vite deployment](https://vite.dev/guide/static-deploy), [Vite workers](https://vite.dev/guide/features#web-workers), [Cantoo PDF-LIB repository](https://github.com/cantoo-scribe/pdf-lib).

   Keep rendering, page geometry, booklet ordering, printer transformations, and PDF writing in separate modules. In particular, make booklet ordering a deterministic calculation that can be tested without the interface or a printer.

   The project model contains source-file references, ordered page entries, crop rules and overrides, cover roles, paper/margin settings, section settings, and printer profile. Stable page IDs preserve edits after reordering. Automatically inserted blanks are derived output rather than permanent source edits.

   The processing sequence is: **source pages → crop geometry → assembled reading order → section padding → sheet placements → printer adjustments → exported PDF**. Interactive previews use the same placement calculations; the final preview renders the generated PDF itself.

9. **Quality, performance, and practical limits**

   Preserve PDF text and vector graphics during export by embedding source content rather than taking screenshots. Handle page rotation, existing crop boxes, nonzero page origins, and unusual PDF coordinate scales explicitly. Image and scanned inputs retain their inherent resolution limits.

   Render thumbnails lazily, cache only a bounded set of page previews, and cancel outdated preview work. Export should show progress and offer cancellation. Workers improve responsiveness but do not eliminate memory limits. Export sections sequentially and release completed exports and obsolete previews. This reduces destination/serialization memory, but the parsed source document still consumes memory proportional to the source. Avoid collecting all section outputs in an in-memory ZIP. Measure source parsing, preview caches, and output allocation separately before promising large-file support. Transfer ArrayBuffers where ownership permits; PDF.js may take ownership of an input buffer, so the viewer and exporter must not reuse a detached buffer.

   Use a typical research paper, a roughly 300-page text book, and a large scanned book as benchmark fixtures. Record browser/device, file size, peak memory, export time, and responsiveness. Set supported limits from these measurements, with readable failures that preserve the current editing session.

   Keep document bytes on the device and bundle required PDF rendering assets with the app. Save paper and printer preferences locally. For the first release, document sessions last until the tab is closed or reloaded; make that clear. Add a best-effort beforeunload guard while editable session work would be lost. PDF export does not save the editable project and must not automatically disable this guard. Browser shutdown/crash recovery is not guaranteed. Portable project save/reopen and opt-in local document persistence can follow.

   Initially reject encrypted PDFs with a clear explanation. For filled forms and visible annotation appearances, establish a tested flattening path or clearly flag unsupported content; never silently omit printable content. Ordinary hyperlink annotations need not remain interactive in the print PDF. Reject corrupt inputs without losing an already-open project. Digital-signature validity and preservation of interactive PDF features are outside the initial print-focused scope.

10. **Implementation order and release gates**

   | Phase | Work | Required result |
   | --- | --- | --- |
   | 1. Prove the PDF engine | Test screen-to-PDF crop round trips across all four rotations, nonzero MediaBox origins, distinct CropBoxes, zoom levels, and UserUnit scales; image comparisons of exported fixtures; text/vector retention; ordering and memory | Crops land on independently known content and survive export without rasterization |
   | 2. Build the core workflow | Import, range selection, visual crop, apply-to-source, paper settings, preview, duplex and simplex front/back exports, back-order/rotation controls, and ordinary one-sided export | A paper can be printed using either printer type through the interface |
   | 3. Complete document assembly | Covers, PDF/image inserts, blanks, reordering, crop exceptions, and folded sections | Books and mixed-content booklets work predictably |
   | 4. Make printing dependable | Calibration, printer profiles, actual-output preview, errors, accessibility, session-loss guard, and performance work | The complete first release works on representative browsers and printers |

   Phase 1 happens before investing heavily in interface polish. If the browser PDF writer fails the fidelity or memory checks, evaluate another writer behind the same module boundary and revisit the architecture using the measured failures. Do not silently fall back to rasterizing entire documents. Fallback candidates are MuPDF.js (official browser bindings; AGPL/commercial licensing choice) and pdfcpu/WASM (validate browser integration, clipping support, and memory behavior). These are research candidates, not prevalidated replacements; selecting one is not a prerequisite to Phase 1. Avoid combining two engines until a measured failure justifies it.

   Target desktop Chrome, Firefox, and Safari initially. Verify browser workflows with automation and verify actual folding and reinsertion on at least one automatic-duplex and one manual-duplex setup.

11. **Definition of done and later additions**

   The first release is complete when a user can import a paper or book, crop any representative page, apply that crop across the source, add image/PDF covers and inserts, inspect all resulting pages and blanks, and print a correctly ordered booklet or set of sections on either a duplex or simplex printer without command-line tools. A one-sided, one-page-per-sheet export must also preserve the chosen crops, inserts, and reading order.

   Acceptance cases must cover one-, four-, five-, and eight-page inputs; source ranges beginning after page 1 (for example 13–20); crop preservation through export; rotated and mixed-size pages; mirrored crop rules after inserting a cover; a low-resolution image cover; a multi-page PDF insert; a back cover with padding before it; and a book spanning multiple sections. Every selected page must appear exactly once unless deliberately duplicated, with no missing or repeated pages at section boundaries.

   Automate rendered comparisons against independently established expected fixtures with labelled corners and coloured crop regions. Use bounded pixel tolerances for antialiasing, retain separate text/vector and page-count/order assertions, and never derive expected geometry using the same function under test. One geometry module owns screen/PDF conversion. Compare the final preview with the downloaded PDF and test printed output for order, orientation, clipping, and margins. Physical printer checks require access to a printer and must be reported separately from automated checks. These checks directly address the old workflow's failure modes.

   Later additions can include direct arXiv import, automatic margin suggestions, saved projects, a title-page designer, bookmark-based chapter selection, right-to-left binding, custom paper sizes, and paper-thickness compensation near the fold. Keep these outside the first-release requirements so the core crop-and-print experience receives the attention it needs.

Implementation status: the local application and automated validation are implemented. The production build passes, with 52 engine/PDF tests, 10 browser workflow/production/stress checks, and 2 additional legacy-document browser checks. Detailed measurements are in `docs/validation.json`; setup and current limitations are in `README.md`. Hardware duplex/simplex calibration and Firefox/Safari validation remain outstanding; automated checks do not certify physical printer behavior.
