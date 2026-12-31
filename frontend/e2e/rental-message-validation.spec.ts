import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

for (const mobile of [false, true]) {
  test(`rental inquiry guidance on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/properties/7", route => route.fulfill({ json: { id: 7, venue_id: 1, title: "Apartment for sale", city: "Northport", description: "Apartment with a terrace.", offer_type: "long_term", area_sqm: 60, rooms: 2, price_cents: 12000000, currency: "EUR", is_published: true } }));
    const requests: Array<{ message: string; request_id: string }> = [];
    await page.route("**/api/properties/7/rental-inquiries", route => {
      requests.push(route.request().postDataJSON());
      return requests.length === 1 ? route.fulfill({ status: 503, json: { detail: "unavailable" } }) : route.fulfill({ status: 201, json: { id: 1 } });
    });
    await page.goto("/properties/7");
    await page.getByLabel("Preferred move-in").fill(shiftDate(propertyToday(), 30));
    const message = page.getByLabel("Message to owner");
    const submit = page.getByRole("button", { name: "Send rental inquiry" });
    for (const value of ["", "   ", "Short", "a".repeat(3001)]) {
      await message.fill(value);
      await submit.click();
      await expect(message).toBeFocused();
      await expect(message).toHaveAttribute("aria-invalid", "true");
      await expect(message).toHaveAccessibleDescription(/Enter a message between 10 and 3000 characters/);
      expect(requests).toHaveLength(0);
    }
    await message.fill("  " + "🏠".repeat(10) + "  ");
    await expect(message).toHaveAccessibleDescription(/Entered: 10\/3000/);
    await expect(message).toHaveAttribute("aria-invalid", "false");
    await message.fill("  I am interested in viewing this apartment.  ");
    await submit.click();
    await expect(page.getByRole("alert")).toContainText("Inquiry was not sent");
    await expect(message).toHaveValue("  I am interested in viewing this apartment.  ");
    await submit.click();
    await expect(page.getByRole("status")).toBeFocused();
    await expect(page.getByRole("status")).toContainText("Inquiry sent to the owner");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual(requests[1]);
    expect(requests[0].message).toBe("I am interested in viewing this apartment.");
  });
}
