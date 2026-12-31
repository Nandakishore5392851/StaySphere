import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

for (const mobile of [false, true]) {
  test(`rental inquiry and agreed viewing on ${mobile ? "mobile" : "desktop"}`, async ({ page }, testInfo) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const terms = { deposit_cents: 0, monthly_bills_cents: 15000, available_from: shiftDate(propertyToday(), 20), minimum_rental_months: 6, pets_policy: "by_agreement" };
    const property = { ...terms, id: 1, venue_id: 1, title: "Apartment for long-term rent", description: "Bright apartment with a terrace in the city center.", city: "Riverton", offer_type: "long_term", area_sqm: 50, rooms: 2, price_cents: 60000, currency: "EUR", contact_email: "owner@example.com", is_published: true };
    let created = false;
    const inquiry = { ...terms, id: 1, property_id: 1, title: property.title, monthly_price_cents: 60000, currency: "EUR", move_in: shiftDate(propertyToday(), 30), duration_months: 12, message: "I am interested in viewing the apartment.", owner_reply: "", viewing_at: null as string | null, status: "open", version: 1, created_at: new Date().toISOString() };
    await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [property], total: 1, limit: 12, offset: 0, has_next: false } }));
    await page.route("**/api/properties/1/rental-inquiries", route => {
      expect(route.request().postDataJSON()).toMatchObject({ move_in: inquiry.move_in, message: inquiry.message, duration_months: 12 });
      created = true;
      return route.fulfill({ status: 201, json: inquiry });
    });
    await page.route(/\/api\/(owner\/rental-inquiries|rental-inquiries\/mine)\?/, route => route.fulfill({ json: { items: created ? [inquiry] : [], total: created ? 1 : 0, has_next: false } }));
    await page.route("**/api/rental-inquiries/1", route => {
      const data = route.request().postDataJSON();
      expect(data.version).toBe(inquiry.version);
      if (data.action === "propose") { inquiry.status = "viewing_proposed"; inquiry.owner_reply = data.owner_reply; inquiry.viewing_at = data.viewing_at; }
      if (data.action === "confirm") inquiry.status = "viewing_confirmed";
      inquiry.version += 1;
      return route.fulfill({ json: inquiry });
    });
    await page.goto("/");
    await page.getByRole("button", { name: `Details: ${property.title}` }).click();
    await expect(page.getByRole("region", { name: "Rental terms", exact: true })).toBeVisible();
    await page.locator(".rental-terms").screenshot({ path: testInfo.outputPath(`rental-terms-${mobile ? "mobile" : "desktop"}.png`) });
    await expect(page.getByLabel("Rental duration (months)")).toHaveAttribute("min", "6");
    await page.getByLabel("Preferred move-in").fill(inquiry.move_in);
    await page.getByLabel("Message to owner").fill(inquiry.message);
    await page.getByRole("button", { name: "Send rental inquiry" }).click();
    await expect(page.getByText("Inquiry sent to the owner")).toBeVisible();
    await page.getByRole("link", { name: "My rental inquiries", exact: true }).click();
    await expect(page.getByText("Open inquiry", { exact: true })).toBeVisible();
    await page.goto("/owner/rentals");
    await page.getByLabel("Reply to tenant").fill("Viewing in front of the main entrance.");
    await page.getByLabel("Propose viewing time (optional)").fill(`${shiftDate(propertyToday(), 5)}T14:00`);
    await page.getByRole("button", { name: "Send viewing proposal" }).click();
    await expect(page.getByText("Viewing proposed", { exact: true })).toBeVisible();
    await page.goto("/rentals");
    await page.getByRole("button", { name: "Accept time" }).click();
    await expect(page.getByText("Viewing confirmed", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("rental-viewing-confirmed.png"), fullPage: true });
  });
}
