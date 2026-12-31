import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

for (const mobile of [false, true]) {
  test(`purchase inquiry, seller viewing and private conversation on ${mobile ? "mobile" : "desktop"}`, async ({ page }, testInfo) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const property = { id: 1, venue_id: 1, title: "Apartment for sale", description: "Bright apartment with a terrace in the city center.", city: "Riverton", offer_type: "sale", area_sqm: 50, rooms: 2, price_cents: 15000000, currency: "EUR", contact_email: "owner@example.com", is_published: true };
    let created = false;
    const inquiry = { id: 1, property_id: 1, title: property.title, asking_price_cents: property.price_cents, currency: "EUR", message: "I am interested in viewing the apartment.", owner_reply: "", viewing_at: null as string | null, status: "open", version: 1, created_at: new Date().toISOString() };
    await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [property], total: 1, limit: 12, offset: 0, has_next: false } }));
    await page.route("**/api/properties/1/sale-inquiries", route => {
      expect(route.request().postDataJSON()).toEqual({ message: inquiry.message, request_id: expect.any(String) });
      created = true;
      return route.fulfill({ status: 201, json: inquiry });
    });
    await page.route(/\/api\/(owner\/sale-inquiries|sale-inquiries\/mine)\?/, route => route.fulfill({ json: { items: created ? [inquiry] : [], total: created ? 1 : 0, has_next: false } }));
    await page.route("**/api/sale-inquiries/1", route => {
      const data = route.request().postDataJSON();
      expect(data.version).toBe(inquiry.version);
      if (data.action === "propose") { inquiry.status = "viewing_proposed"; inquiry.owner_reply = data.owner_reply; inquiry.viewing_at = data.viewing_at; }
      if (data.action === "confirm") inquiry.status = "viewing_confirmed";
      if (data.action === "withdraw") inquiry.status = "withdrawn";
      inquiry.version += 1;
      return route.fulfill({ json: inquiry });
    });
    await page.route("**/api/sale-inquiries/1/messages", route => route.fulfill({ json: { items: [
      { id: 1, sender: "buyer", kind: "message", body: inquiry.message, created_at: inquiry.created_at, read_at: null },
      { id: 2, sender: "owner", kind: "message", body: "I will bring the documentation to the viewing.", created_at: inquiry.created_at, read_at: null },
    ], has_more: false, next_before_id: null, unread_count: 1 } }));
    await page.route("**/api/sale-inquiries/1/messages/read", route => {
      expect(route.request().postDataJSON()).toEqual({ message_ids: [2] });
      return route.fulfill({ json: { unread_count: 0 } });
    });
    await page.goto("/");
    await page.getByRole("button", { name: `Details: ${property.title}` }).click();
    await expect(page.getByLabel("Preferred move-in")).toHaveCount(0);
    await page.getByLabel("Message to seller").fill(inquiry.message);
    await page.getByRole("button", { name: "Send purchase inquiry" }).click();
    await expect(page.getByText("Purchase inquiry sent")).toBeVisible();
    await page.getByRole("link", { name: "My purchase inquiries", exact: true }).click();
    await expect(page.getByText("Open inquiry", { exact: true })).toBeVisible();
    await expect(page.getByText(/month|Preferred move-in/)).toHaveCount(0);
    await page.goto("/owner/sales");
    await page.getByLabel("Reply to buyer").fill("Viewing in front of the main entrance.");
    await page.getByLabel("Propose viewing time (optional)").fill(`${shiftDate(propertyToday(), 5)}T14:00`);
    await page.getByRole("button", { name: "Send viewing proposal" }).click();
    await expect(page.getByText("Viewing proposed", { exact: true })).toBeVisible();
    await page.goto("/sales");
    await page.getByRole("button", { name: "Accept time" }).click();
    await expect(page.getByText("Viewing confirmed", { exact: true })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /Add to calendar/ }).click();
    expect((await download).suggestedFilename()).toBe("staysphere-sale-viewing-1.ics");
    await page.getByRole("button", { name: /Open conversation/ }).click();
    await expect(page.getByRole("list", { name: "Conversation history" }).getByText("You", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Mark shown messages as read" }).click();
    await expect(page.getByText("1 unread")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("sales-viewing.png"), fullPage: true });
    await page.getByRole("button", { name: "Withdraw inquiry" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText("Withdrawn inquiry", { exact: true })).toBeVisible();
  });
}
