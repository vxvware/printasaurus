import { test, expect } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";
import { readFile } from "node:fs/promises";

test("production bundle renders local assets and downloads a real booklet", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(
    process.env.PRINTASAURUS_TEST_URL || "http://127.0.0.1:5179/",
  );
  await page.getByRole("button", { name: /Try a sample booklet/ }).click();
  await expect(page.getByTestId("crop-overlay")).toBeVisible();
  await page.getByLabel("right crop margin", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  await page.getByRole("button", { name: /04.*Print & export/ }).click();
  await page.getByRole("button", { name: /^Generate / }).click();
  await expect(
    page.getByRole("button", { name: /^Download PDF/ }),
  ).toBeVisible();
  await page.locator(".export-paper").scrollIntoViewIfNeeded();
  await expect(page.locator(".export-paper .pdf-canvas")).toHaveAttribute(
    "data-ready",
    "true",
  );
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download PDF/ }).click();
  const download = await waiting;
  expect(
    (
      await PDFDocument.load(await readFile((await download.path())!))
    ).getPageCount(),
  ).toBe(4);
  expect(errors).toEqual([]);
});
