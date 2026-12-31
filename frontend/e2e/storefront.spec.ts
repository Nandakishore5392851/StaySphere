import { expect, test } from "./fixtures";
import type { PropertyListing } from "../src/property-types";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [], total: 0, limit: 12, offset: 0, has_next: false } }));
  await page.route("**/api/auth/me", route => route.fulfill({ status: 401, json: { detail: "Not signed in" } }));
  await page.route("**/api/venues", route => route.fulfill({ json: [] }));
  await page.route("**/api/promotions/active", route => route.fulfill({ json: [] }));
});

test("property storefront links to the existing booking and authentication flow", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: /somewhere waiting/i }),
  ).toBeVisible();
  await page.getByRole("link", { name: /legacy reservation system/i }).click();
  await expect(page).toHaveURL(/\/booking$/);

  await expect(
    page.getByRole("heading", { name: /the right space/i }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: /welcome back/i }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("property search and contact work on desktop and mobile", async ({ page }, testInfo) => {
  const listing = { id: 42, venue_id: 1, title: "An apartment for a fresh start", description: "A bright apartment with a terrace and park views.", city: "Northport", offer_type: "sale", area_sqm: 64, rooms: 3, price_cents: 15600000, currency: "EUR", contact_email: "owner@example.com", is_published: true };
  await page.route("**/api/properties?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const matches = (!params.get("city") || params.get("city") === "Northport") && (!params.get("offer_type") || params.get("offer_type") === "sale");
    return route.fulfill({ json: { items: matches ? [listing] : [], total: matches ? 1 : 0, limit: 12, offset: 0, has_next: false } });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: listing.title })).toBeVisible();
  await page.locator(".ph-shortcuts").screenshot({ path: testInfo.outputPath("staysphere-shortcuts-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".ph-shortcuts").screenshot({ path: testInfo.outputPath("staysphere-shortcuts-mobile.png") });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Short stay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No listings match this selection." })).toBeVisible();
  await page.getByRole("button", { name: "For sale", exact: true }).click();
  await page.getByPlaceholder("City or destination").fill("Northport");
  await page.getByRole("button", { name: /Search listings/ }).click();
  await page.getByRole("button", { name: `Details: ${listing.title}` }).click();
  await expect(page.getByText(listing.description)).toBeVisible();
  await expect(page.getByRole("link", { name: /Contact owner/ })).toHaveAttribute("href", /mailto:owner%40example.com/);
  await page.screenshot({ path: testInfo.outputPath("properties-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: /Contact owner/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("properties-mobile.png"), fullPage: true });
});

test("owner can publish a property from the existing dashboard", async ({ page }, testInfo) => {
  const listings: PropertyListing[] = [];
  await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 1, email: "owner@example.com", role: "owner" } }));
  await page.route("**/api/owner/stats", route => route.fulfill({ json: { total_venues: 1, total_resources: 0, total_reservations: 0, total_revenue_cents: 0, reservations_by_status: {}, top_resources: [] } }));
  await page.route("**/api/owner/venues", route => route.fulfill({ json: [{ id: 1, name: "My property", address: "Downtown", description: null, owner_id: 1 }] }));
  await page.route("**/api/owner/resources", route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/reservations", route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/properties?*", route => route.fulfill({ json: { items: listings, total: listings.length, limit: 20, offset: 0, has_next: false } }));
  await page.route("**/api/properties", route => {
    const listing = { ...route.request().postDataJSON(), id: 1 };
    listings.push(listing);
    return route.fulfill({ status: 201, json: listing });
  });
  await page.goto("/owner");
  await page.getByRole("button", { name: "New listing" }).click();
  await page.getByLabel("Offer type").selectOption("long_term");
  await page.getByRole("combobox", { name: "Property type", exact: true }).selectOption("apartment");
  await page.getByLabel("Neighborhood", { exact: true }).fill("Oldtown");
  await page.getByRole("spinbutton", { name: /Floor/ }).fill("0");
  await page.getByRole("combobox", { name: "Parking", exact: true }).selectOption("false");
  await page.getByRole("combobox", { name: "Heating", exact: true }).selectOption("district");
  await page.getByLabel("Listing title").fill("Apartment for rent");
  await page.getByLabel("City or destination").fill("Riverton");
  await page.getByLabel("Area (m²)").fill("60");
  await page.getByLabel("Rooms (0 for studio)").fill("2");
  await page.getByLabel("Price / month").fill("850");
  await page.getByLabel("Description", { exact: true }).fill("A comfortable apartment in the city center with a terrace.");
  await page.getByLabel(/Public contact email/).fill("owner@example.com");
  await page.getByRole("checkbox", { name: /Publish listing/ }).check();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("property-owner-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Save listing" }).click();
  await expect(page.getByText("Listing published on the home page.")).toBeVisible();
  expect(listings[0]).toMatchObject({ price_cents: 85000, offer_type: "long_term", is_published: true });
  expect(listings[0]).toMatchObject({ property_type: "apartment", neighborhood: "Oldtown", floor: 0, has_parking: false, heating: "district", has_elevator: null });
  await expect(page.getByRole("button", { name: "Edit: Apartment for rent" })).toBeVisible();
});
