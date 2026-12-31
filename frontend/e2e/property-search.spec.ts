import { expect, test } from "./fixtures";

test("advanced filters serialize prices, survive pagination and reset on mobile", async ({ page }, testInfo) => {
  const requests: URLSearchParams[] = [];
  await page.route("**/api/properties?*", route => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    return route.fulfill({ json: { items: [], total: 13, limit: 12, offset: Number(params.get("offset")), has_next: params.get("offset") === "0" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Long-term rental", exact: true }).click();
  await page.getByText("Advanced filters & sorting").click();
  await page.getByLabel("Min price", { exact: true }).fill("500.25");
  await page.getByLabel("Max price", { exact: true }).fill("750");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByLabel("Rooms").fill("0");
  await page.getByLabel("Sort by").selectOption("price_asc");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect.poll(() => requests.at(-1)?.get("min_price_cents")).toBe("50025");
  expect(requests.at(-1)?.get("max_price_cents")).toBe("75000");
  expect(requests.at(-1)?.get("rooms")).toBe("0");
  expect(requests.at(-1)?.get("currency")).toBe("USD");
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => requests.at(-1)?.get("offset")).toBe("12");
  expect(requests.at(-1)?.get("min_price_cents")).toBe("50025");
  expect(requests.at(-1)?.get("sort")).toBe("price_asc");
  await page.getByLabel("Min area (m²)").fill("25");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect.poll(() => requests.at(-1)?.get("offset")).toBe("0");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel("Min price", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("search-filters-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect.poll(() => requests.at(-1)?.has("min_price_cents")).toBe(false);
  expect(requests.at(-1)?.has("rooms")).toBe(false);
  expect(requests.at(-1)?.has("offer_type")).toBe(false);
});
