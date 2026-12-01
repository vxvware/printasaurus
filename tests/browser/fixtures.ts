import type { Page } from "@playwright/test";
import { makeSample } from "../../src/core/pdf";

export async function uploadSample(page: Page) {
  const source = await makeSample();
  await page.getByLabel("Choose PDF or image files").setInputFiles({
    name: source.name,
    mimeType: "application/pdf",
    buffer: Buffer.from(source.bytes),
  });
}
