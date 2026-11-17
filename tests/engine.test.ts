import { describe, it, expect } from "vitest";
import {
  PDFDocument,
  PDFName,
  PDFNumber,
  degrees,
  rgb,
  StandardFonts,
} from "@cantoo/pdf-lib";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import {
  cropBox,
  pdfToUpright,
  uprightToPdf,
  validateCrop,
} from "../src/core/geometry";
import { layoutBooklet, exportSides } from "../src/core/layout";
import { applyCrop, swapParity } from "../src/core/edits";
import { exportPdf, importSource, makeSample } from "../src/core/pdf";
import {
  DEFAULT_SETTINGS,
  emptyProject,
  effectiveCrop,
  FULL_CROP,
  type PageEntry,
  type PageInfo,
} from "../src/core/types";
const require = createRequire(import.meta.url),
  { PNG } = require("pngjs");
const entries = (n: number): PageEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    pageIndex: i,
    rotation: 0,
  }));
const crop = { left: 0.1, top: 0.2, right: 0.8, bottom: 0.7 };

describe("crop coordinate contract", () => {
  const expected = [
    [50, 200, 330, 500],
    [90, 80, 290, 500],
    [90, 140, 370, 440],
    [130, 140, 330, 560],
  ];
  for (const [i, angle] of [0, 90, 180, 270].entries())
    it(`maps upright crop to independently calculated coordinates at ${angle}°`, () => {
      const info: PageInfo = {
        box: [10, 20, 410, 620],
        rotation: angle,
        userUnit: 2,
        width: 800,
        height: 1200,
      };
      const box = cropBox(crop, info);
      box.forEach((value, k) => expect(value).toBeCloseTo(expected[i][k]));
      for (const [u, v] of [
        [0, 0],
        [0.25, 0.75],
        [1, 1],
      ]) {
        const [x, y] = uprightToPdf(u, v, info),
          point = pdfToUpright(x, y, info);
        expect(point[0]).toBeCloseTo(u);
        expect(point[1]).toBeCloseTo(v);
      }
    });
  it("rejects inverted, empty, nonfinite, and out-of-page crops", () => {
    for (const c of [
      { ...crop, left: 0.9 },
      { ...crop, top: NaN },
      { ...crop, right: 1.1 },
      { ...crop, bottom: crop.top },
    ])
      expect(() => validateCrop(c)).toThrow();
  });
});

describe("booklet ordering and edits", () => {
  it("produces the independently known eight-page fold order", () => {
    expect(
      layoutBooklet(entries(8), DEFAULT_SETTINGS).sides.map((s) =>
        s.pages.map((p) => p.number),
      ),
    ).toEqual([
      [8, 1],
      [2, 7],
      [6, 3],
      [4, 5],
    ]);
  });
  for (const n of [1, 4, 5, 8, 17, 33, 301])
    for (const sectionSheets of [0, 1, 4])
      it(`keeps all ${n} pages exactly once with section size ${sectionSheets}`, () => {
        const layout = layoutBooklet(entries(n), {
          ...DEFAULT_SETTINGS,
          sectionSheets,
        });
        const ids = layout.sides
          .flatMap((s) =>
            s.pages.flatMap((p) => (p.entry ? [Number(p.entry.id)] : [])),
          )
          .sort((a, b) => a - b);
        expect(ids).toEqual(Array.from({ length: n }, (_, i) => i));
        expect(layout.sections.every((s) => s.length % 4 === 0)).toBe(true);
        expect(layout.sheets * 4).toBe(n + layout.blanks);
      });
  it("pads before a designated back cover", () => {
    const pages = entries(5);
    pages[4].role = "back";
    expect(
      layoutBooklet(pages, DEFAULT_SETTINGS).sections[0].map(
        (p) => p.entry?.id ?? null,
      ),
    ).toEqual(["0", "1", "2", "3", null, null, null, "4"]);
  });
  it("splits fronts and backs and reverses only the back stack", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      profile: { ...DEFAULT_SETTINGS.profile, reverseBacks: true },
    };
    const layout = layoutBooklet(entries(8), settings);
    expect(exportSides(layout, settings, "front").map((s) => s.sheet)).toEqual([
      1, 2,
    ]);
    expect(exportSides(layout, settings, "back").map((s) => s.sheet)).toEqual([
      2, 1,
    ]);
  });
  it("one-sided mode has no automatic padding and keeps reading order", () => {
    const layout = layoutBooklet(entries(5), {
      ...DEFAULT_SETTINGS,
      mode: "onesided",
    });
    expect(layout.blanks).toBe(0);
    expect(layout.sides.map((s) => s.pages[0].number)).toEqual([1, 2, 3, 4, 5]);
  });
  it("source crop excludes inserted files and overrides take precedence", () => {
    const project = emptyProject();
    project.pages = [
      { ...entries(1)[0], sourceId: "book" },
      { ...entries(1)[0], id: "cover", sourceId: "cover" },
    ];
    const next = applyCrop(project, "0", crop, "source");
    expect(effectiveCrop(next.pages[0], next)).toEqual(crop);
    expect(effectiveCrop(next.pages[1], next)).toEqual(FULL_CROP);
    const override = applyCrop(next, "0", FULL_CROP, "page");
    expect(effectiveCrop(override.pages[0], override)).toEqual(FULL_CROP);
  });
  it("range 13–20 and inserted cover keep original parity; swap works", () => {
    const project = emptyProject();
    project.pages = [
      { id: "cover", pageIndex: 0, rotation: 0 },
      ...entries(8).map((p, i) => ({
        ...p,
        pageIndex: i + 12,
        sourceId: "book",
      })),
    ];
    const next = applyCrop(project, "0", crop, "odd");
    expect(effectiveCrop(next.pages[1], next)).toEqual(crop);
    expect(effectiveCrop(next.pages[2], next)).toEqual(FULL_CROP);
    const swapped = swapParity(next, "book");
    expect(effectiveCrop(swapped.pages[1], swapped)).toEqual(FULL_CROP);
    expect(effectiveCrop(swapped.pages[2], swapped)).toEqual(crop);
  });
});

describe("real PDF output", () => {
  const colors = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
  ];
  const expectedCorners = [
    [0, 1, 2, 3],
    [2, 0, 3, 1],
    [3, 2, 1, 0],
    [1, 3, 0, 2],
  ];
  for (const origin of [false, true])
    for (const distinctCrop of [false, true])
      for (const [ri, angle] of [0, 90, 180, 270].entries())
        it(`renders clipped content at ${angle}°, shifted origin=${origin}, distinct CropBox=${distinctCrop}`, async () => {
          const doc = await PDFDocument.create(),
            page = doc.addPage([240, 240]);
          const x = origin ? 37 : 0,
            y = origin ? -23 : 0;
          page.setMediaBox(
            x - (distinctCrop ? 20 : 0),
            y - (distinctCrop ? 20 : 0),
            distinctCrop ? 240 : 200,
            distinctCrop ? 240 : 200,
          );
          page.setCropBox(x, y, 200, 200);
          page.setRotation(degrees(angle));
          page.node.set(PDFName.of("UserUnit"), PDFNumber.of(origin ? 2 : 1));
          page.drawRectangle({
            x,
            y,
            width: 200,
            height: 200,
            color: rgb(1, 0, 1),
          });
          [
            [0, 50],
            [50, 50],
            [0, 0],
            [50, 0],
          ].forEach(([dx, dy], index) =>
            page.drawRectangle({
              x: x + 50 + dx,
              y: y + 50 + dy,
              width: 50,
              height: 50,
              color: rgb(
                ...(colors[index].map((n) => n / 255) as [
                  number,
                  number,
                  number,
                ]),
              ),
            }),
          );
          const source = await importSource(
            await doc.save(),
            "geometry.pdf",
            "geometry",
          );
          const project = emptyProject();
          project.settings.mode = "onesided";
          project.settings.margin = 0;
          project.pages = [
            {
              id: "p",
              sourceId: source.id,
              pageIndex: 0,
              rotation: 0,
              crop: { left: 0.25, top: 0.25, right: 0.75, bottom: 0.75 },
            },
          ];
          const bytes = await exportPdf({ project, sources: [source] });
          const dir = mkdtempSync(join(tmpdir(), "printasaurus-raster-"));
          try {
            writeFileSync(join(dir, "out.pdf"), bytes);
            execFileSync("pdftoppm", [
              "-r",
              "36",
              "-singlefile",
              "-png",
              join(dir, "out.pdf"),
              join(dir, "out"),
            ]);
            const png = PNG.sync.read(readFileSync(join(dir, "out.png")));
            // A 612pt square is centred on a 612x792pt letter sheet. Independent sample points.
            [
              [76, 121],
              [230, 121],
              [76, 275],
              [230, 275],
            ].forEach(([px, py], i) => {
              const pos = (py * png.width + px) * 4;
              expect([...png.data.slice(pos, pos + 3)]).toEqual(
                colors[expectedCorners[ri][i]],
              );
            });
            let magenta = 0;
            for (let i = 0; i < png.data.length; i += 4)
              if (
                png.data[i] > 240 &&
                png.data[i + 1] < 15 &&
                png.data[i + 2] > 240
              )
                magenta++;
            expect(magenta).toBe(0);
            // Full golden raster comparison, excluding two pixels at antialiased edges.
            // Expected pixels are generated from the independent physical layout above.
            let mismatches = 0;
            for (let py = 0; py < 396; py++)
              for (let px = 0; px < 306; px++) {
                if (
                  [45, 198, 351].some((edge) => Math.abs(py - edge) <= 2) ||
                  Math.abs(px - 153) <= 2
                )
                  continue;
                const expected =
                  py < 45 || py >= 351
                    ? [255, 255, 255]
                    : colors[
                        expectedCorners[ri][
                          (py < 198 ? 0 : 2) + (px < 153 ? 0 : 1)
                        ]
                      ];
                const index = (py * png.width + px) * 4;
                if (
                  expected.some(
                    (value, channel) =>
                      Math.abs(png.data[index + channel] - value) > 8,
                  )
                )
                  mismatches++;
              }
            expect(mismatches).toBe(0);
          } finally {
            rmSync(dir, { recursive: true, force: true });
          }
        });
  it("preserves selectable text, exact range order and manual-duplex rotation", async () => {
    const source = await makeSample(),
      project = emptyProject();
    project.pages = entries(4).map((e, i) => ({
      ...e,
      sourceId: source.id,
      pageIndex: i + 2,
    }));
    project.settings.profile.backRotation = 180;
    const bytes = await exportPdf({ project, sources: [source] });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(1).getRotation().angle).toBe(180);
    const dir = mkdtempSync(join(tmpdir(), "printasaurus-text-"));
    try {
      writeFileSync(join(dir, "out.pdf"), bytes);
      const text = execFileSync("pdftotext", [join(dir, "out.pdf"), "-"], {
        encoding: "utf8",
      });
      expect(text).toContain("A slower rhythm");
      expect(text).toContain("Make some room");
      expect(text).not.toContain("A little book");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("handles source blanks and rejects damaged/encrypted input", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const source = await importSource(await doc.save(), "blank.pdf", "blank");
    const project = emptyProject();
    project.pages = [{ ...entries(1)[0], sourceId: "blank" }];
    expect(
      (
        await PDFDocument.load(await exportPdf({ project, sources: [source] }))
      ).getPageCount(),
    ).toBe(2);
    await expect(
      importSource(new Uint8Array([1, 2, 3]), "bad.pdf", "bad"),
    ).rejects.toThrow();
    doc.encrypt({
      userPassword: "test-password",
      ownerPassword: "owner-password",
    });
    await expect(
      importSource(await doc.save(), "encrypted.pdf", "locked"),
    ).rejects.toThrow("Encrypted PDFs");
  });
  it("refuses forms and visible annotations rather than dropping their appearances", async () => {
    const formDoc = await PDFDocument.create(),
      page = formDoc.addPage();
    const field = formDoc.getForm().createTextField("name");
    field.setText("Keep this text");
    field.addToPage(page);
    await expect(
      importSource(await formDoc.save(), "form.pdf", "form"),
    ).rejects.toThrow("form fields");
    const marked = await PDFDocument.create(),
      markedPage = marked.addPage();
    const annotation = marked.context.obj({
      Type: "Annot",
      Subtype: "Text",
      Rect: [10, 10, 30, 30],
      Contents: "Important note",
      F: 4,
    });
    markedPage.node.set(
      PDFName.of("Annots"),
      marked.context.obj([marked.context.register(annotation)]),
    );
    await expect(
      importSource(await marked.save(), "annotated.pdf", "marked"),
    ).rejects.toThrow("visible annotations");
  });
  it("embeds PNG covers without loss of image data and clips fill to its own slot", async () => {
    const image = new PNG({ width: 80, height: 40 });
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = 255;
      image.data[i + 3] = 255;
    }
    const source = await importSource(PNG.sync.write(image), "red.png", "red");
    const project = emptyProject();
    project.pages = [
      { id: "image", sourceId: "red", pageIndex: 0, rotation: 90, fit: "fill" },
    ];
    expect(source.pixels).toEqual([80, 40]);
    const bytes = await exportPdf({ project, sources: [source] });
    const dir = mkdtempSync(join(tmpdir(), "printasaurus-fill-"));
    try {
      writeFileSync(join(dir, "out.pdf"), bytes);
      execFileSync("pdftoppm", [
        "-f",
        "1",
        "-r",
        "36",
        "-singlefile",
        "-png",
        join(dir, "out.pdf"),
        join(dir, "out"),
      ]);
      const png = PNG.sync.read(readFileSync(join(dir, "out.png")));
      const pixel = (x: number, y: number) => [
        ...png.data.slice((y * png.width + x) * 4, (y * png.width + x) * 4 + 3),
      ];
      expect(pixel(100, 150)).toEqual([255, 255, 255]); // blank left slot
      expect(pixel(300, 150)).toEqual([255, 0, 0]); // image right slot
      expect(pixel(198, 150)).toEqual([255, 255, 255]); // fold safety margin
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
