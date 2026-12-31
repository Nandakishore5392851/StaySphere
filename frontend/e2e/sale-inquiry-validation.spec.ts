import { expect, test } from "./fixtures";

for (const mobile of [false, true]) {
  test(`sale inquiry guidance on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/properties/7", route => route.fulfill({ json: { id: 7, venue_id: 1, title: "Apartment for sale", city: "Northport", description: "Apartment with a balcony.", offer_type: "sale", area_sqm: 60, rooms: 2, price_cents: 12000000, currency: "EUR", is_published: true } }));
    const requests: Array<{ message: string; request_id: string }> = [];
    await page.route("**/api/properties/7/sale-inquiries", route => {
      requests.push(route.request().postDataJSON());
      return requests.length === 1 ? route.fulfill({ status: 503, json: { detail: "unavailable" } }) : route.fulfill({ status: 201, json: { id: 1 } });
    });
    await page.goto("/properties/7");
    const message = page.getByLabel("Message to seller");
    const submit = page.getByRole("button", { name: "Send purchase inquiry" });
    for (const value of ["", "   ", "Too short", "a".repeat(3001)]) {
      await message.fill(value);
      await submit.click();
      await expect(message).toBeFocused();
      await expect(message).toHaveAttribute("aria-invalid", "true");
      await expect(message).toHaveAccessibleDescription(/Enter a message between 10 and 3000/);
      expect(requests).toHaveLength(0);
    }
    await message.fill("  " + "🏠".repeat(10) + "  ");
    await expect(message).toHaveAccessibleDescription(/Entered: 10\/3000/);
    await expect(message).toHaveAttribute("aria-invalid", "false");
    await message.fill("  I would like to view this apartment.  ");
    await submit.click();
    await expect(page.getByRole("alert")).toContainText("Confirmation was not received");
    await expect(message).toHaveValue("  I would like to view this apartment.  ");
    await submit.click();
    await expect(page.getByRole("status")).toBeFocused();
    await expect(page.getByRole("status")).toContainText("Purchase inquiry sent");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual(requests[1]);
    expect(requests[0].message).toBe("I would like to view this apartment.");
  });
}
