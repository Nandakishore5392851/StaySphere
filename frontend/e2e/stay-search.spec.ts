import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

test("availability search carries dates into inline and direct booking forms", async ({ page }, testInfo) => {
  const arrival = shiftDate(propertyToday(), 10);
  const departure = shiftDate(arrival, 3);
  const listing = { id: 7, venue_id: 1, title: "Available apartment", city: "Northport", description: "Entire apartment for a family vacation.", offer_type: "short_stay", area_sqm: 60, rooms: 2, price_cents: 6500, currency: "EUR", contact_email: "owner@example.com", is_published: true, booking_enabled: true, max_guests: 4, minimum_nights: 2, timezone: "Europe/Paris" };
  const searches: URLSearchParams[] = [];
  await page.route("**/api/properties?*", route => {
    searches.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { items: [listing], total: 1, limit: 12, offset: 0, has_next: false } });
  });
  await page.route("**/api/properties/7", route => route.fulfill({ json: listing }));
  await page.route("**/api/properties/7/calendar?*", route => route.fulfill({ json: { occupied: [] } }));
  await page.route("**/api/properties/7/stay-quote", route => {
    expect(route.request().postDataJSON()).toEqual({ check_in: arrival, check_out: departure, guests: 3 });
    return route.fulfill({ json: { nights: 3, nightly_rate_cents: 6500, total_cents: 19500, currency: "EUR", timezone: "Europe/Paris", payment_method: "pay_on_arrival" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Short stay", exact: true }).click();
  await page.getByText("Advanced filters & sorting").click();
  await page.getByLabel("Check-in date").fill(arrival);
  await page.getByLabel("Check-out date").fill(departure);
  await page.getByLabel("Guests in search").fill("3");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect.poll(() => searches.at(-1)?.get("check_in")).toBe(arrival);
  expect(searches.at(-1)?.get("guests")).toBe("3");
  await page.getByRole("button", { name: `Details: ${listing.title}` }).click();
  await expect(page.getByLabel("Check-in", { exact: true })).toHaveValue(arrival);
  await expect(page.getByLabel("Guests", { exact: true })).toHaveValue("3");
  await page.getByRole("link", { name: listing.title, exact: true }).click();
  await page.reload();
  await expect(page.getByLabel("Check-in", { exact: true })).toHaveValue(arrival);
  await expect(page.getByLabel("Check-out", { exact: true })).toHaveValue(departure);
  await expect(page.getByLabel("Guests", { exact: true })).toHaveValue("3");
  await page.getByRole("button", { name: "Check availability and price" }).click();
  await expect(page.getByRole("button", { name: "Confirm reservation" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("stay-search-booking.png"), fullPage: true });
});
