import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

for (const mobile of [false, true]) {
  test(`saved status retry preserves inquiry on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => localStorage.setItem("staysphere_token", "session"));
    const listing = { id: 7, venue_id: 1, title: "Riverside apartment", city: "Northport", description: "Apartment with a terrace.", offer_type: "long_term", area_sqm: 60, rooms: 2, price_cents: 65000, currency: "EUR", is_published: true };
    let loads = 0;
    let attempts = 0;
    let inquiries = 0;
    await page.route("**/api/properties/7", route => { loads++; return route.fulfill({ json: listing }); });
    await page.route("**/api/properties/7/rental-inquiries", route => { inquiries++; return route.fulfill({ status: 201, json: { id: 1 } }); });
    await page.route("**/api/favorites/properties/status?*", route => {
      attempts++;
      return attempts < 3 ? route.fulfill({ status: 503, json: { detail: "unavailable" } }) : route.fulfill({ json: { property_ids: [7] } });
    });
    await page.goto("/properties/7");
    await expect(page.getByRole("alert")).toContainText("Saved listing status could not be loaded");
    const initialLoads = loads;
    const moveIn = shiftDate(propertyToday(), 30);
    await page.getByLabel("Preferred move-in").fill(moveIn);
    await page.getByLabel("Message to owner").fill("I would like to view the apartment next week.");
    for (let retry = 0; retry < 2; retry++) {
      await page.getByRole("button", { name: "Try again" }).click();
      if (retry === 0) await expect(page.getByRole("alert")).toContainText("Saved listing status could not be loaded");
      else await expect(page.getByRole("button", { name: `Remove from saved: ${listing.title}` })).toBeEnabled();
      await expect(page.getByLabel("Preferred move-in")).toHaveValue(moveIn);
      await expect(page.getByLabel("Message to owner")).toHaveValue("I would like to view the apartment next week.");
      expect(loads).toBe(initialLoads);
      expect(inquiries).toBe(0);
    }
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test(`listing links open a shareable page with rental inquiry on ${mobile ? "mobile" : "desktop"}`, async ({ page }, testInfo) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const listing = { id: 7, venue_id: 1, title: "Riverside apartment", city: "Northport", description: "Bright apartment with a terrace and river view.", offer_type: "long_term", area_sqm: 60, rooms: 2, price_cents: 65000, currency: "EUR", contact_email: "owner@example.com", is_published: true };
    await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [listing], total: 1, limit: 12, offset: 0, has_next: false } }));
    await page.route("**/api/properties/7", route => route.fulfill({ json: listing }));
    await page.route("**/api/properties/7/rental-inquiries", route => {
      expect(route.request().postDataJSON()).toMatchObject({ message: "I am interested in viewing this apartment.", duration_months: 12 });
      return route.fulfill({ status: 201, json: { id: 1 } });
    });
    await page.goto("/");
    await page.getByRole("link", { name: listing.title, exact: true }).click();
    await expect(page).toHaveURL(/\/properties\/7$/);
    await page.reload();
    await expect(page.getByRole("heading", { name: listing.title, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${listing.title} | StaySphere`);
    await page.getByLabel("Preferred move-in").fill(shiftDate(propertyToday(), 30));
    await page.getByLabel("Message to owner").fill("I am interested in viewing this apartment.");
    await page.getByRole("button", { name: "Send rental inquiry" }).click();
    await expect(page.getByText("Inquiry sent to the owner")).toBeVisible();
    await page.getByRole("button", { name: "Copy listing link" }).click();
    await expect(page.getByText("Link copied.").or(page.getByLabel("Copy address manually"))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("property-detail.png"), fullPage: true });
    await page.route("**/api/properties/7", route => route.fulfill({ status: 404, json: { detail: "Listing not found" } }));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Listing unavailable." })).toBeVisible();
    await expect(page.getByRole("heading", { name: listing.title })).toHaveCount(0);
    await page.goto("/properties/not-a-number");
    await expect(page.getByRole("heading", { name: "Listing unavailable." })).toBeVisible();
  });
}
