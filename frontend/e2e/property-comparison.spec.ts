import { expect, test } from "./fixtures";

test("compares across result pages and filters on mobile", async ({ page }, testInfo) => {
  const base = { venue_id: 1, city: "Riverton", description: "Apartment in the city center with a balcony.", offer_type: "sale", area_sqm: 50, rooms: 2, currency: "EUR", price_cents: 10000000, contact_email: "owner@example.com", is_published: true };
  await page.route("**/api/properties?*", route => {
    const url = new URL(route.request().url());
    const later = Number(url.searchParams.get("offset")) > 0;
    return route.fulfill({ json: { items: [{ ...base, id: later ? 2 : 1, title: later ? "Apartment B" : "Apartment A", offer_type: url.searchParams.get("offer_type") || "sale" }], total: 13, offset: later ? 12 : 0, limit: 12, has_next: !later } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Compare: Apartment A" }).click();
  await expect(page.getByRole("button", { name: "Show comparison" })).toBeDisabled();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Compare: Apartment B" }).click();
  await page.getByRole("button", { name: "Show comparison" }).click();
  const comparison = page.getByRole("region", { name: "Listing comparison", exact: true });
  await expect(comparison.getByRole("link", { name: "Apartment A" })).toBeVisible();
  await expect(comparison.getByRole("link", { name: "Apartment B" })).toHaveAttribute("href", "/properties/2");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await comparison.screenshot({ path: testInfo.outputPath("comparison-mobile.png") });
  await page.getByRole("button", { name: "Remove from comparison: Apartment A" }).click();
  await page.getByRole("button", { name: "Short stay", exact: true }).click();
  await page.getByRole("button", { name: "Compare: Apartment A" }).click();
  await expect(page.getByRole("alert")).toContainText("same offer type and currency");
  await page.getByRole("button", { name: "Clear comparison" }).click();
  await page.getByRole("button", { name: "Compare: Apartment A" }).click();
  await expect(page.getByRole("heading", { name: "Listing comparison (1/3)" })).toBeVisible();
});
