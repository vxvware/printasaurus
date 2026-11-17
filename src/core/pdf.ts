import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFArray,
  PDFDict,
  degrees,
  rgb,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from "@cantoo/pdf-lib";
import { cropBox, pageSlot, paperSize, placement, rotation } from "./geometry";
import { exportSides, layoutBooklet } from "./layout";
import {
  effectiveCrop,
  type PageInfo,
  type Project,
  type Source,
} from "./types";

export function getPageInfo(
  page: ReturnType<PDFDocument["getPage"]>,
): PageInfo {
  const m = page.getMediaBox(),
    c = page.getCropBox();
  let box: PageInfo["box"] = [
    Math.max(m.x, c.x),
    Math.max(m.y, c.y),
    Math.min(m.x + m.width, c.x + c.width),
    Math.min(m.y + m.height, c.y + c.height),
  ];
  if (box[2] <= box[0] || box[3] <= box[1])
    box = [m.x, m.y, m.x + m.width, m.y + m.height];
  const angle = rotation(page.getRotation().angle),
    rawUnit = page.node.get(PDFName.of("UserUnit"));
  const userUnit =
    rawUnit instanceof PDFNumber && rawUnit.asNumber() > 0
      ? rawUnit.asNumber()
      : 1;
  const w = (box[2] - box[0]) * userUnit,
    h = (box[3] - box[1]) * userUnit;
  return {
    box,
    rotation: angle,
    userUnit,
    width: angle % 180 ? h : w,
    height: angle % 180 ? w : h,
  };
}

export async function importSource(
  bytes: Uint8Array,
  name: string,
  sourceId: string,
): Promise<Source> {
  const image = /\.(png|jpe?g)$/i.test(name);
  try {
    if (image) {
      const doc = await PDFDocument.create();
      const embedded = /\.png$/i.test(name)
        ? await doc.embedPng(bytes)
        : await doc.embedJpg(bytes);
      const { width, height } = embedded;
      if (width * height > 100_000_000)
        throw new Error(
          "This image is too large. Please use an image under 100 megapixels.",
        );
      doc
        .addPage([width, height])
        .drawImage(embedded, { x: 0, y: 0, width, height });
      return {
        id: sourceId,
        name,
        bytes: await doc.save(),
        pages: doc.getPages().map(getPageInfo),
        kind: "image",
        pixels: [width, height],
      };
    }
    const doc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      preserveXFA: true,
    });
    if (doc.isEncrypted)
      throw new Error(
        "Encrypted PDFs are not supported. Save an unencrypted copy first.",
      );
    if (doc.getPageCount() === 0) throw new Error("This PDF has no pages.");
    const form = doc.getForm();
    if (form.hasXFA())
      throw new Error(
        "This PDF contains XFA forms. Flatten it to a regular PDF before importing.",
      );
    const fields = form.getFields();
    // The writer currently catches some flattening errors and removes the fields anyway.
    // Reject forms until a strict, appearance-preserving flattening path is validated.
    if (fields.length)
      throw new Error(
        "This PDF contains interactive form fields. Flatten the forms in a PDF editor before importing so their appearance is preserved.",
      );
    for (const [i, page] of doc.getPages().entries()) {
      const annotations = page.node.Annots();
      if (!annotations) continue;
      for (let j = 0; j < annotations.size(); j++) {
        const annotation = annotations.lookup(j);
        if (!(annotation instanceof PDFDict)) continue;
        const subtype = annotation.get(PDFName.of("Subtype"))?.toString();
        const flags =
          annotation.lookupMaybe(PDFName.of("F"), PDFNumber)?.asNumber() ?? 0;
        if (subtype !== "/Link" && !(flags & 3))
          throw new Error(
            `Page ${i + 1} has visible annotations that cannot be preserved safely. Flatten annotations in a PDF editor and import again.`,
          );
      }
    }
    return {
      id: sourceId,
      name,
      bytes,
      pages: doc.getPages().map(getPageInfo),
      kind: "pdf",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt|password/i.test(message))
      throw new Error(
        "Encrypted PDFs are not supported. Save an unencrypted copy first.",
      );
    if (/parse|header|invalid pdf/i.test(message))
      throw new Error(
        "This file could not be read as a PDF. The file may be damaged or have the wrong extension.",
      );
    throw error;
  }
}

export type ExportRequest = {
  project: Project;
  sources: Source[];
  pass?: "all" | "front" | "back";
  section?: number;
};
export async function exportPdf(
  { project, sources, pass = "all", section = 0 }: ExportRequest,
  progress: (value: number) => void = () => {},
): Promise<Uint8Array> {
  const layout = layoutBooklet(project.pages, project.settings),
    sides = exportSides(layout, project.settings, pass, section);
  if (!sides.length) throw new Error("Add at least one page before exporting.");
  const out = await PDFDocument.create();
  out.setTitle("Printasaurus booklet");
  out.setCreator("Printasaurus");
  const documents = new Map<string, PDFDocument>();
  const needed = new Set(
    sides.flatMap((s) => s.pages.map((p) => p.entry?.sourceId).filter(Boolean)),
  );
  for (const source of sources)
    if (needed.has(source.id))
      documents.set(
        source.id,
        await PDFDocument.load(source.bytes, { updateMetadata: false }),
      );
  const embedded = new Map<
    string,
    Awaited<ReturnType<PDFDocument["embedPage"]>>
  >();
  // Embed each source's pages together so their shared fonts/images are copied once.
  // Individual embedPage calls create separate resource copiers and inflate books.
  for (const source of sources) {
    const doc = documents.get(source.id);
    if (!doc) continue;
    const wanted = new Map<
      string,
      {
        page: ReturnType<PDFDocument["getPage"]>;
        box: ReturnType<typeof cropBox>;
      }
    >();
    for (const side of sides)
      for (const logical of side.pages) {
        const entry = logical.entry;
        if (entry?.sourceId !== source.id) continue;
        const original = doc.getPage(entry.pageIndex);
        if (!original.node.Contents()) continue;
        const box = cropBox(
          effectiveCrop(entry, project),
          source.pages[entry.pageIndex],
        );
        wanted.set(`${source.id}:${entry.pageIndex}:${box.join(",")}`, {
          page: original,
          box,
        });
      }
    const requests = [...wanted.values()];
    const assets = await out.embedPages(
      requests.map((r) => r.page),
      requests.map(({ box }) => ({
        left: box[0],
        bottom: box[1],
        right: box[2],
        top: box[3],
      })),
    );
    [...wanted.keys()].forEach((key, i) => embedded.set(key, assets[i]));
  }
  for (const [sideIndex, side] of sides.entries()) {
    const page = out.addPage(paperSize(project.settings));
    for (const [slotIndex, logical] of side.pages.entries()) {
      const entry = logical.entry;
      if (!entry?.sourceId) continue;
      const source = sources.find((s) => s.id === entry.sourceId),
        doc = documents.get(entry.sourceId);
      if (!source || !doc)
        throw new Error("A source document is missing. Reimport the document.");
      const original = doc.getPage(entry.pageIndex),
        info = source.pages[entry.pageIndex];
      // Empty PDF pages legitimately lack a Contents stream and cannot be embedded.
      if (!original.node.Contents()) continue;
      const crop = effectiveCrop(entry, project),
        box = cropBox(crop, info);
      const key = `${source.id}:${entry.pageIndex}:${box.join(",")}`;
      const asset = embedded.get(key)!;
      const slot = pageSlot(project.settings, slotIndex),
        place = placement(
          box,
          info.rotation + entry.rotation,
          slot,
          entry.fit === "fill",
        );
      page.pushOperators(
        pushGraphicsState(),
        rectangle(slot.x, slot.y, slot.width, slot.height),
        clip(),
        endPath(),
      );
      page.drawPage(asset, {
        x: place.x,
        y: place.y,
        width: place.width,
        height: place.height,
        rotate: degrees(place.rotation),
      });
      page.pushOperators(popGraphicsState());
    }
    const angle =
      project.settings.mode === "onesided"
        ? 0
        : side.side === "front"
          ? project.settings.profile.frontRotation
          : project.settings.profile.backRotation;
    page.setRotation(degrees(angle));
    progress(Math.round(((sideIndex + 1) / sides.length) * 90));
  }
  const bytes = await out.save();
  progress(100);
  return bytes;
}

export async function makeSample(calibration = false): Promise<Source> {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= 8; i++) {
    const page = doc.addPage([432, 612]);
    page.drawText(
      calibration ? "PRINTASAURUS / PRINTER TEST" : "FIELD NOTES / VOL. 01",
      { x: 52, y: 556, font: bold, size: 9, color: rgb(0.23, 0.34, 0.22) },
    );
    page.drawText(
      calibration
        ? `Page ${i}`
        : [
            "A little book",
            "Start with a page",
            "Make some room",
            "Keep what matters",
            "Fold it together",
            "A slower rhythm",
            "Notes to keep",
            "Made to be held",
          ][i - 1],
      { x: 52, y: 475, size: 28, font: bold },
    );
    const lines = calibration
      ? [
          "TOP OF PAGE",
          "Print at 100% with one PDF page per side.",
          "Fold the two sheets together.",
          "Pages should read 1 through 8, all upright.",
          "",
          "Mark the top edge and feed direction.",
          "If backs are upside down, rotate backs 180.",
          "If sheets mismatch, reverse back order.",
        ]
      : [
          "Some things are better on paper.",
          "A collection of ideas. A paper worth reading.",
          "A few pages you want to carry with you.",
          "",
          "Draw a crop around this text to remove",
          "the extra margins. Apply it to the source,",
          "then arrange your pages and make a booklet.",
          "",
          "The original PDF stays on your device.",
          "The small details stay sharp in print.",
        ];
    lines.forEach((line, n) =>
      page.drawText(line, {
        x: 52,
        y: 414 - n * 23,
        font,
        size: 12,
        color: rgb(0.24, 0.25, 0.23),
      }),
    );
    page.drawLine({
      start: { x: 52, y: 96 },
      end: { x: 380, y: 96 },
      thickness: 1,
      color: rgb(0.7, 0.72, 0.65),
    });
    page.drawText(`${i}`, { x: 210, y: 64, font: bold, size: 12 });
    if (calibration) {
      page.drawLine({
        start: { x: 365, y: 504 },
        end: { x: 365, y: 552 },
        thickness: 4,
      });
      page.drawLine({
        start: { x: 365, y: 552 },
        end: { x: 354, y: 539 },
        thickness: 4,
      });
      page.drawLine({
        start: { x: 365, y: 552 },
        end: { x: 376, y: 539 },
        thickness: 4,
      });
    }
  }
  return {
    id: calibration ? "calibration" : crypto.randomUUID(),
    name: calibration ? "Printer calibration.pdf" : "Field notes.pdf",
    bytes: await doc.save(),
    pages: doc.getPages().map(getPageInfo),
    kind: "pdf",
  };
}
