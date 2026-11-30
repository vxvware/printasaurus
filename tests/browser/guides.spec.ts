import { test, expect } from "@playwright/test";

const site = process.env.PRINTASAURUS_TEST_URL || "http://127.0.0.1:5179/";

test("guides and browser history preserve booklet edits and generated output", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(site);
  await page.getByRole("button", { name: /Try a sample booklet/ }).click();
  await expect(page.getByTestId("crop-overlay")).toBeVisible();
  await page.getByLabel("right crop margin", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  await page.getByRole("button", { name: /04.*Print & export/ }).click();
  await page.getByRole("button", { name: /^Generate / }).click();
  await expect(
    page.getByRole("button", { name: /^Download PDF/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Guides", exact: true }).click();
  await page.getByRole("link", { name: /Your first duplex booklet/ }).click();
  await expect(page).toHaveURL(/#\/guides\/duplex-booklet$/);
  await expect(
    page.getByRole("heading", {
      name: "Your first duplex booklet",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".app-content")).toBeHidden();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: /A little know-how/ }),
  ).toBeVisible();
  await page.goForward();
  // The brand must return to the current project, without opening the reset dialog.
  await page.getByRole("link", { name: "printasaurus." }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Download PDF/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Crop margins$/ }).click();
  await expect(
    page.getByLabel("right crop margin", { exact: true }),
  ).toHaveValue("8");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("right crop margin", { exact: true }),
  ).toHaveValue("0");
  expect(errors).toEqual([]);
});

test("mobile guide deep links load with local branding and readable commands", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("#/guides/duplex-booklet", site).href);
  await expect(page).toHaveTitle("Your first duplex booklet — Printasaurus");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your first duplex booklet",
  );
  await page
    .getByText("Epson ET-M1170: Linux driver example", { exact: true })
    .click();
  await expect(page.getByLabel("Epson ET-M1170 print command")).toBeVisible();
  const logo = page.getByRole("img", { name: "VXVware", exact: true });
  await expect(logo).toHaveAttribute("src", "/vxvware-logo.png");
  await expect(logo).toHaveJSProperty("naturalWidth", 600);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your first duplex booklet",
  );
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Make a booklet" })
    .click();
  await expect(
    page.getByRole("button", { name: /Try a sample booklet/ }),
  ).toBeVisible();
});
