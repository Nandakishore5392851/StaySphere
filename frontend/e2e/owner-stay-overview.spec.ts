import { expect, test } from "./fixtures";

test("owner filters all reservations and opens blocks for an unpublished property on mobile", async ({ page }, testInfo) => {
  const listing = { id: 7, venue_id: 1, title: "Riverside apartment", city: "Northport", description: "An entire apartment near the city center and river.", offer_type: "short_stay", area_sqm: 50, rooms: 2, price_cents: 6500, currency: "EUR", contact_email: "host@example.com", is_published: false, timezone: "Europe/Paris" };
  const stay = { id: 9, property_id: 7, title: listing.title, city: listing.city, status: "confirmed", check_in: "2030-10-04", check_out: "2030-10-07", check_in_time: "14:00", check_out_time: "11:00", timezone: "Europe/Paris", guests: 2, total_cents: 19500, currency: "EUR", contact_email: "host@example.com", guest_email: "guest@example.com" };
  await page.route("**/api/owner/stays?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const filtered = params.get("day") === "arrivals";
    return route.fulfill({ json: { items: [{ ...stay, status: params.get("status") ?? "confirmed" }], total: filtered ? 23 : 30, has_next: params.get("offset") === "0", arrivals_today: 23, departures_today: 4, properties: [{ id: 7, title: listing.title }] } });
  });
  await page.goto("/owner/stays");
  await expect(page.getByRole("button", { name: "Arriving today 23" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Previous" })).toBeEnabled();
  await page.getByRole("combobox", { name: "Property", exact: true }).selectOption("7");
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
  await page.getByRole("button", { name: "Arriving today 23" }).click();
  await expect(page.getByText("Total: 23")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("owner-overview-mobile.png"), fullPage: true });
  await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 1, email: "owner@example.com", role: "owner" } }));
  for (const path of ["venues", "promotions/active", "owner/resources", "owner/reservations"]) await page.route(`**/api/${path}`, route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/venues", route => route.fulfill({ json: [{ id: 1, name: "Apartment", address: "Downtown", owner_id: 1 }] }));
  await page.route("**/api/owner/stats", route => route.fulfill({ json: { total_venues: 1, total_resources: 0, total_reservations: 0, total_revenue_cents: 0, reservations_by_status: {}, top_resources: [] } }));
  await page.route("**/api/owner/properties?*", route => route.fulfill({ json: { items: [], total: 0, limit: 20, offset: 0, has_next: false } }));
  await page.route("**/api/owner/properties/7", route => route.fulfill({ json: listing }));
  await page.route("**/api/owner/properties/7/stay-blocks?*", route => route.fulfill({ json: { items: [], total: 0, has_next: false } }));
  await page.getByRole("link", { name: "Manage blocks" }).click();
  await expect(page).toHaveURL(/\/owner\?blocks=7$/);
  await expect(page.getByRole("region", { name: `Blocks: ${listing.title}` })).toBeVisible();
  await expect(page.getByText("Active blocks: 0")).toBeVisible();
});
