import { test, expect, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts, rgb, degrees } from "@cantoo/pdf-lib";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url),
  { PNG } = require("pngjs");
async function sample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try a sample booklet/ }).click();
  await expect(
    page.getByRole("heading", { name: "Keep the good stuff." }),
  ).toBeVisible();
  await expect(page.getByTestId("crop-overlay")).toBeVisible();
}
async function printStep(page: Page) {
  await page.getByRole("button", { name: /04.*Print & export/ }).click();
}
async function generate(page: Page) {
  await page.getByRole("button", { name: /^Generate / }).click();
  await expect(
    page.getByRole("button", { name: /^Download / }).first(),
  ).toBeVisible();
  await page.locator(".export-paper").scrollIntoViewIfNeeded();
  await expect(page.locator(".export-paper .pdf-canvas")).toHaveAttribute(
    "data-ready",
    "true",
  );
}
async function downloaded(page: Page, name: RegExp) {
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name }).click();
  const download = await wait;
  const path = await download.path();
  return PDFDocument.load(new Uint8Array(await readFile(path!)));
}
async function fixture(count: number) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < count; i++)
    doc
      .addPage([400, 600])
      .drawText(`Fixture page ${i + 1}`, { x: 40, y: 530, size: 20, font });
  return Buffer.from(await doc.save());
}

test("landing page, actual crop drag, apply to source, undo, and sharp duplex download", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [],
    external: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      new URL(r.url()).origin !== new URL(baseURL!).origin
    )
      external.push(r.url());
  });
  await page.goto("/");
  await page.screenshot({ path: "test-results/landing.png", fullPage: true });
  await sample(page);
  const box = await page.getByTestId("crop-overlay").boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.12, box!.y + box!.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(
    box!.x + box!.width * 0.88,
    box!.y + box!.height * 0.9,
    { steps: 12 },
  );
  await page.mouse.up();
  expect(
    Number(
      await page.getByLabel("left crop margin", { exact: true }).inputValue(),
    ),
  ).toBeGreaterThan(15);
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  await page
    .getByRole("button", { name: "Select booklet page 4", exact: true })
    .click();
  expect(
    Number(
      await page.getByLabel("left crop margin", { exact: true }).inputValue(),
    ),
  ).toBeGreaterThan(15);
  await page.screenshot({
    path: "test-results/crop-workspace.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("left crop margin", { exact: true }),
  ).toHaveValue("0");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await printStep(page);
  await generate(page);
  const pdf = await downloaded(page, /^Download PDF/);
  expect(pdf.getPageCount()).toBe(4);
  await page.screenshot({
    path: "test-results/export-workspace.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test("source ranges, odd/even crops, and one-sided export keep selected pages", async ({
  page,
}) => {
  await sample(page);
  await page.getByRole("button", { name: /Import$/ }).click();
  await page.getByLabel("Include source pages", { exact: true }).fill("3-6");
  await page.getByRole("button", { name: "Apply page selection" }).click();
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(4);
  await page.getByRole("button", { name: /Crop margins$/ }).click();
  await page.getByLabel("left crop margin", { exact: true }).fill("12");
  await page.getByLabel("Crop scope").selectOption("odd");
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  await page
    .getByRole("button", { name: "Select booklet page 2", exact: true })
    .click();
  await expect(
    page.getByLabel("left crop margin", { exact: true }),
  ).toHaveValue("0");
  await page.getByRole("button", { name: "Swap odd / even crops" }).click();
  await expect(
    page.getByLabel("left crop margin", { exact: true }),
  ).toHaveValue("12");
  await printStep(page);
  await page
    .getByLabel("Printing mode", { exact: true })
    .selectOption("onesided");
  await generate(page);
  const pdf = await downloaded(page, /^Download PDF/);
  expect(pdf.getPageCount()).toBe(4);
  expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
});

test("simplex export, back reversal/rotation, saved profiles, sections and calibration", async ({
  page,
}) => {
  await sample(page);
  await printStep(page);
  await page
    .getByLabel("Printing mode", { exact: true })
    .selectOption("simplex");
  await page.locator("summary").click();
  await page.getByLabel("Reverse back-stack order").check();
  await page.getByLabel("Back rotation", { exact: true }).selectOption("180");
  await page
    .getByLabel("Printer profile name", { exact: true })
    .fill("Test Brother");
  await page
    .getByLabel("Reinsertion notes", { exact: true })
    .fill("Face up, marked edge first.");
  await page
    .getByRole("button", { name: "Save printer profile", exact: true })
    .click();
  await generate(page);
  const front = await downloaded(page, /^Download fronts/),
    back = await downloaded(page, /^Download backs/);
  expect(front.getPageCount()).toBe(2);
  expect(back.getPageCount()).toBe(2);
  expect(front.getPage(0).getRotation().angle).toBe(0);
  expect(back.getPage(0).getRotation().angle).toBe(180);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("printasaurus.profiles")!)[0].name,
    ),
  ).toBe("Test Brother");
  await page
    .getByRole("button", { name: "Make a two-sheet printer test" })
    .click();
  await expect(page.getByRole("status")).toContainText("Two-sheet test ready");
  const calibration = await downloaded(page, /^Download fronts/);
  expect(calibration.getPageCount()).toBe(2);
});

test("image cover, PDF inserts, back-cover padding, reordering and independent crops", async ({
  page,
}) => {
  await sample(page);
  await page.getByLabel("left crop margin", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  const image = new PNG({ width: 80, height: 120 });
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = 70;
    image.data[i + 1] = 120;
    image.data[i + 2] = 50;
    image.data[i + 3] = 255;
  }
  await page.getByLabel("Choose PDF or image files").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: PNG.sync.write(image),
  });
  await expect(
    page.getByRole("dialog", { name: "Make room for your pages." }),
  ).toBeVisible();
  await page.getByLabel("Insert position").selectOption("front");
  await page.getByLabel("Add a blank inside cover").check();
  await page.getByRole("button", { name: "Insert pages", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(10);
  await page.getByRole("button", { name: /Crop margins$/ }).click();
  await expect(
    page.getByLabel("left crop margin", { exact: true }),
  ).toHaveValue("0");
  await page.getByLabel("Choose PDF or image files").setInputFiles({
    name: "appendix.pdf",
    mimeType: "application/pdf",
    buffer: await fixture(3),
  });
  await page.getByLabel("Pages to add", { exact: true }).fill("2-3");
  await page.getByLabel("Insert position").selectOption("back");
  await page.getByRole("button", { name: "Insert pages", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(12);
  await page.getByRole("button", { name: "Add blank", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(13);
  await printStep(page);
  await generate(page);
  const pdf = await downloaded(page, /^Download PDF/);
  expect(pdf.getPageCount()).toBe(8);
});

test("failed imports retain the editing session and invalid ranges explain errors", async ({
  page,
}) => {
  await sample(page);
  await page.getByLabel("Choose PDF or image files").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("not a pdf"),
  });
  await expect(page.getByRole("alert")).toContainText("could not be read");
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(8);
  await page.getByRole("button", { name: /Import$/ }).click();
  await page.getByLabel("Include source pages", { exact: true }).fill("8-3");
  await page.getByRole("button", { name: "Apply page selection" }).click();
  await expect(page.getByRole("alert")).toContainText("ascending order");
  await expect(
    page.getByRole("button", { name: /^Select booklet page/ }),
  ).toHaveCount(8);
});

test("PDF.js viewport and export geometry agree for rotated boxes at different zoom levels", async ({
  page,
}) => {
  test.skip(
    !!process.env.PRINTASAURUS_TEST_URL,
    "This test imports Vite development modules; CI runs it locally before deployment.",
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    // Load the app modules in the browser so this checks the real PDF.js version.
    const { pdfjs } = await import("/src/pdf-viewer.ts");
    const { uprightToPdf } = await import("/src/core/geometry.ts");
    const { PDFDocument, degrees, PDFName, PDFNumber } =
      await import("/node_modules/.vite/deps/@cantoo_pdf-lib.js");
    const checks: number[] = [];
    for (const angle of [0, 90, 180, 270]) {
      const doc = await PDFDocument.create(),
        page = doc.addPage([500, 700]);
      page.setMediaBox(-20, -40, 500, 700);
      page.setCropBox(10, 20, 400, 600);
      page.setRotation(degrees(angle));
      page.node.set(PDFName.of("UserUnit"), PDFNumber.of(2));
      const loading = pdfjs.getDocument({ data: await doc.save() });
      const loaded = await loading.promise,
        pdfPage = await loaded.getPage(1);
      for (const scale of [0.5, 1, 2]) {
        const vp = pdfPage.getViewport({ scale });
        for (const [u, v] of [
          [0.1, 0.2],
          [0.8, 0.7],
          [0, 0],
          [1, 1],
        ]) {
          const actual = vp.convertToPdfPoint(u * vp.width, v * vp.height);
          const expected = uprightToPdf(u, v, {
            box: [10, 20, 410, 620],
            rotation: angle,
            userUnit: 2,
            width: vp.width,
            height: vp.height,
          });
          checks.push(
            Math.abs(actual[0] - expected[0]),
            Math.abs(actual[1] - expected[1]),
          );
        }
      }
      await loading.destroy();
    }
    return Math.max(...checks);
  });
  expect(result).toBeLessThan(0.00001);
});

test("mobile workspace remains usable without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sample(page);
  await page.screenshot({
    path: "test-results/mobile-crop.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.getByLabel("top crop margin", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  await printStep(page);
  await generate(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
});

test("keyboard dialog focus and reload warning protect the editable session after export", async ({
  page,
}) => {
  await sample(page);
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Keep editing", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Start new booklet", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Keep editing", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await printStep(page);
  await generate(page);
  const dialog = page.waitForEvent("dialog");
  await page.evaluate(() => {
    setTimeout(() => location.reload(), 0);
  });
  const warning = await dialog;
  expect(warning.type()).toBe("beforeunload");
  await warning.dismiss();
  await expect(
    page.getByRole("button", { name: /^Download PDF/ }),
  ).toBeVisible();
});
