import { test, expect } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const fixtureDir = process.env.PRINTASAURUS_FIXTURE_DIR;
test.describe("local document benchmarks", () => {
  test.skip(
    !fixtureDir,
    "Set PRINTASAURUS_FIXTURE_DIR to test local legacy documents; no books are included in the repository.",
  );
  for (const [file, count] of [
    [
      "[2404.17570] A manufacturable platform for photonic quantum computing.pdf",
      20,
    ],
    ["probability_theory.pdf", 759],
  ] as const) {
    test(`imports, crops and exports ${count} pages`, async ({
      page,
      browser,
    }) => {
      test.setTimeout(180000);
      await page.goto("/");
      const metrics = await page.context().newCDPSession(page);
      await metrics.send("Performance.enable");
      const before = await metrics.send("Performance.getMetrics");
      const start = Date.now();
      await page
        .getByLabel("Choose PDF or image files")
        .setInputFiles(join(fixtureDir!, file));
      await expect(page.getByTestId("crop-overlay")).toBeVisible({
        timeout: 90000,
      });
      const importedMs = Date.now() - start;
      await page.getByLabel("left crop margin", { exact: true }).fill("5");
      await page
        .getByRole("button", { name: "Apply crop", exact: true })
        .click();
      await page.getByRole("button", { name: /04.*Print & export/ }).click();
      await page
        .getByLabel("Folded sections", { exact: true })
        .selectOption("4");
      const exportStart = Date.now();
      await page.getByRole("button", { name: /^Generate / }).click();
      await expect(
        page.getByRole("button", { name: /^Download PDF/ }),
      ).toBeVisible({ timeout: 90000 });
      const exportMs = Date.now() - exportStart;
      await page.locator(".export-paper").scrollIntoViewIfNeeded();
      await expect(page.locator(".export-paper .pdf-canvas")).toHaveAttribute(
        "data-ready",
        "true",
        { timeout: 45000 },
      );
      const waiting = page.waitForEvent("download");
      await page.getByRole("button", { name: /^Download PDF/ }).click();
      const download = await waiting,
        bytes = await readFile((await download.path())!);
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(Math.ceil(count / 4) * 2);
      // Exercise independent section export, not just a full-book output.
      await page
        .getByLabel("Export section", { exact: true })
        .selectOption("1");
      await page.getByRole("button", { name: /^Generate / }).click();
      await expect(
        page.getByRole("button", { name: /^Download PDF/ }),
      ).toBeVisible({ timeout: 90000 });
      const sectionWaiting = page.waitForEvent("download");
      await page.getByRole("button", { name: /^Download PDF/ }).click();
      const section = await sectionWaiting;
      expect(
        (
          await PDFDocument.load(await readFile((await section.path())!))
        ).getPageCount(),
      ).toBe(8);
      await page.locator(".export-paper").scrollIntoViewIfNeeded();
      await expect(page.locator(".export-paper .pdf-canvas")).toHaveAttribute(
        "data-ready",
        "true",
      );
      const after = await metrics.send("Performance.getMetrics");
      await mkdir("test-results/benchmarks", { recursive: true });
      await writeFile(
        `test-results/benchmarks/${count}-pages.json`,
        JSON.stringify(
          {
            file,
            count,
            browser: browser.version(),
            importedMs,
            exportMs,
            inputBytes: (await readFile(join(fixtureDir!, file))).length,
            outputBytes: bytes.length,
            mainThreadHeapBefore: before.metrics.find(
              (m) => m.name === "JSHeapUsedSize",
            )?.value,
            mainThreadHeapAfter: after.metrics.find(
              (m) => m.name === "JSHeapUsedSize",
            )?.value,
            caveat:
              "Main-thread CDP heap is not total memory or peak worker memory. Timings include UI/browser-test overhead.",
          },
          null,
          2,
        ),
      );
      await page.screenshot({
        path: `test-results/benchmarks/${count}-pages.png`,
      });
    });
  }
});
