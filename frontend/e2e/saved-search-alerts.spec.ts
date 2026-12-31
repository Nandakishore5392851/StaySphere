import { expect, test } from "./fixtures";

test("mobile user opts in, opens a matching property from the inbox and opts out", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("staysphere_token", "alert-user"));
  const search = { id: 1, name: "My apartment", path: "/?city=Northport&offer_type=long_term", alerts_enabled: false };
  const listing = { id: 7, venue_id: 1, title: "Riverside apartment", city: "Northport", description: "Apartment with a balcony.", offer_type: "long_term", area_sqm: 60, rooms: 2, price_cents: 65000, currency: "EUR", contact_email: "owner@example.com", is_published: true };
  const changes: boolean[] = [];
  await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 2, email: "member@example.com", role: "customer" } }));
  await page.route("**/api/venues*", route => route.fulfill({ json: [] }));
  await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 12, has_next: false } }));
  await page.route("**/api/properties/7", route => route.fulfill({ json: listing }));
  await page.route("**/api/saved-searches", route => route.fulfill({ json: [search] }));
  await page.route("**/api/saved-searches/1/alerts", route => {
    expect(route.request().method()).toBe("PATCH");
    search.alerts_enabled = route.request().postDataJSON().enabled;
    changes.push(search.alerts_enabled);
    return route.fulfill({ json: search });
  });
  await page.route("**/api/notifications/my?*", route => route.fulfill({ json: {
    items: [{ id: 1, user_id: 2, title: "New listing: My apartment", message: "Riverside apartment matches your search.", action_path: "/properties/7", is_read: false, created_at: "2026-10-03T10:00:00Z" }],
    total: 1, offset: 0, limit: 50, has_next: false,
  } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Account searches", exact: true }).click();
  const panel = page.getByRole("region", { name: "Account searches", exact: true });
  await expect(panel.getByText("Alerts: disabled", { exact: true })).toBeVisible();
  expect(changes).toEqual([]);
  await panel.getByRole("button", { name: "Enable alerts: My apartment" }).click();
  await expect(panel.getByRole("button", { name: "Disable alerts: My apartment" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.screenshot({ path: testInfo.outputPath("search-alerts-mobile.png") });
  await panel.getByRole("link", { name: "in-app inbox" }).click();
  await expect(page.getByRole("heading", { name: "New listing: My apartment" })).toBeVisible();
  await page.getByRole("link", { name: "View listing ↗" }).click();
  await expect(page).toHaveURL(/\/properties\/7$/);
  await expect(page.getByRole("heading", { name: listing.title, exact: true })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Account searches", exact: true }).click();
  await panel.getByRole("button", { name: "Disable alerts: My apartment" }).click();
  await expect(panel.getByText("Alerts: disabled", { exact: true })).toBeVisible();
  expect(changes).toEqual([true, false]);
});
