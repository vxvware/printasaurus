import { test, expect } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url),
  { PNG } = require("pngjs");

test("120-page synthetic scan: resolution warning, cancellation, export, and sampled process memory", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const png = new PNG({ width: 512, height: 768 });
  let seed = 42;
  for (let y = 0; y < 768; y++)
    for (let x = 0; x < 512; x++) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const line = x > 45 && x < 465 && y > 70 && y < 700 && y % 24 < 4;
      const gray = line ? 35 + (seed >>> 27) : 215 + (seed >>> 27),
        i = (y * 512 + x) * 4;
      png.data[i] = png.data[i + 1] = png.data[i + 2] = gray;
      png.data[i + 3] = 255;
    }
  const image = PNG.sync.write(png),
    doc = await PDFDocument.create();
  // Separate image objects model pages of a scan, even though this fixture repeats a pattern.
  for (let i = 0; i < 120; i++) {
    const asset = await doc.embedPng(image);
    doc
      .addPage([512, 768])
      .drawImage(asset, { x: 0, y: 0, width: 512, height: 768 });
  }
  const bytes = Buffer.from(await doc.save());
  await page.goto("/");
  const session = await browser.newBrowserCDPSession();
  const memory: { phase: string; aggregateRssBytes: number }[] = [];
  let phase = "baseline",
    sampling = false;
  async function sampleMemory() {
    if (sampling) return;
    sampling = true;
    try {
      const { processInfo } = await session.send("SystemInfo.getProcessInfo");
      const sizes = await Promise.all(
        processInfo.map(async (p) => {
          try {
            const status = await readFile(`/proc/${p.id}/status`, "utf8");
            return Number(status.match(/^VmRSS:\s+(\d+)/m)?.[1] ?? 0) * 1024;
          } catch {
            return 0;
          }
        }),
      );
      memory.push({
        phase,
        aggregateRssBytes: sizes.reduce((a, b) => a + b, 0),
      });
    } finally {
      sampling = false;
    }
  }
  await sampleMemory();
  const timer = setInterval(() => void sampleMemory(), 250);
  try {
    phase = "import";
    const start = Date.now();
    await page
      .getByLabel("Choose PDF or image files")
      .setInputFiles({
        name: "Synthetic scan.pdf",
        mimeType: "application/pdf",
        buffer: bytes,
      });
    await expect(page.getByTestId("crop-overlay")).toBeVisible({
      timeout: 90000,
    });
    const importMs = Date.now() - start;
    await page.getByRole("button", { name: /04.*Print & export/ }).click();
    await expect(
      page
        .locator(".control-panel .warning")
        .filter({ hasText: "pixels per printed inch" }),
    ).toBeVisible();
    await page.getByLabel("Folded sections", { exact: true }).selectOption("4");
    // Cancel on the first UI frame: fast machines may finish before a second
    // Playwright round trip can click the transient cancel button.
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const cancel = [
          ...document.querySelectorAll<HTMLButtonElement>(
            '[aria-label="PDF processing"] button',
          ),
        ].find((b) => b.textContent === "Cancel");
        if (cancel) {
          observer.disconnect();
          cancel.click();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await page.getByRole("button", { name: /^Generate / }).click();
    await expect(page.getByRole("status")).toContainText("Cancelled");
    await expect(
      page.getByRole("button", { name: /^Select booklet page/ }),
    ).toHaveCount(120);
    phase = "export";
    const exportStart = Date.now();
    await page.getByRole("button", { name: /^Generate / }).click();
    await expect(
      page.getByRole("button", { name: /^Download PDF/ }),
    ).toBeVisible({ timeout: 90000 });
    const exportMs = Date.now() - exportStart;
    await sampleMemory();
    phase = "preview";
    await page.locator(".export-paper").scrollIntoViewIfNeeded();
    await expect(page.locator(".export-paper .pdf-canvas")).toHaveAttribute(
      "data-ready",
      "true",
      { timeout: 30000 },
    );
    const wait = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Download PDF/ }).click();
    const downloaded = await wait,
      result = await readFile((await downloaded.path())!);
    expect((await PDFDocument.load(result)).getPageCount()).toBe(60);
    await mkdir("test-results/benchmarks", { recursive: true });
    await writeFile(
      "test-results/benchmarks/synthetic-scan.json",
      JSON.stringify(
        {
          fixture:
            "120 raster pages, 512 × 768 pixels each, deterministic grayscale paper noise",
          browser: browser.version(),
          sourceBytes: bytes.length,
          outputBytes: result.length,
          importMs,
          exportMs,
          baselineRssBytes: memory[0]?.aggregateRssBytes,
          sampledImportPeakRssBytes: Math.max(
            ...memory
              .filter((m) => m.phase === "import")
              .map((m) => m.aggregateRssBytes),
          ),
          sampledExportPeakRssBytes: Math.max(
            ...memory
              .filter((m) => m.phase === "export")
              .map((m) => m.aggregateRssBytes),
          ),
          samples: memory.length,
          caveat:
            "Linux aggregate RSS for Chromium processes, sampled every 250 ms; includes shared pages and baseline browser overhead. This is not a portable memory ceiling or exact peak. It excludes fixture generation in the test runner.",
        },
        null,
        2,
      ),
    );
  } finally {
    clearInterval(timer);
    await session.detach();
  }
});
