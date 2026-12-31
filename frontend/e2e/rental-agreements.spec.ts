import { expect, test } from "./fixtures";
import type { RentalAgreement, RentalCharge } from "../src/rental-agreement-types";

for (const mobile of [false, true]) {
  test(`rental agreement and manual payment on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const inquiry = { id: 1, property_id: 1, title: "Long-term rental", monthly_price_cents: 60000, currency: "EUR", move_in: "2030-01-31", duration_months: 3, message: "Apartment inquiry", owner_reply: "", viewing_at: null, status: "open", version: 1, created_at: "2029-12-01T00:00:00Z" };
    let agreement: RentalAgreement | null = null;
    let charge: RentalCharge = { id: 1, sequence: 1, due_date: "2030-01-31", amount_cents: 60000, paid: false, version: 1, updated_at: null };
    await page.route(/\/api\/(owner\/rental-inquiries|rental-inquiries\/mine)\?/, route => route.fulfill({ json: { items: [inquiry], total: 1, has_next: false } }));
    await page.route(/\/api\/rental-inquiries\/1\/agreements(?:\?|$)/, route => {
      if (route.request().method() === "POST") {
        const data = route.request().postDataJSON();
        expect(data).toMatchObject({ months: 3, monthly_cents: 60000, deposit_cents: 0 });
        agreement = { ...data, id: 1, inquiry_id: 1, title: inquiry.title, currency: "EUR", timezone: "Europe/Paris", end_date: "2030-04-30", status: "proposed", version: 1, created_at: inquiry.created_at, accepted_at: null };
        return route.fulfill({ status: 201, json: agreement });
      }
      return route.fulfill({ json: agreement ? [agreement] : [] });
    });
    await page.route("**/api/rental-agreements/1/decision", route => {
      expect(route.request().postDataJSON()).toEqual({ version: 1, action: "accept" });
      agreement = { ...agreement!, status: "accepted", version: 2, accepted_at: inquiry.created_at };
      return route.fulfill({ json: agreement });
    });
    await page.route("**/api/rental-agreements/1/charges", route => route.fulfill({ json: [charge] }));
    await page.route("**/api/rental-agreements/1/charges/1", route => {
      expect(route.request().postDataJSON()).toEqual({ version: 1, paid: true });
      charge = { ...charge, paid: true, version: 2, updated_at: inquiry.created_at };
      return route.fulfill({ json: charge });
    });
    await page.route("**/api/rental-agreements/1/charges/1/events", route => route.fulfill({ json: [{ id: 1, paid: true, version: 2, created_at: inquiry.created_at }] }));
    await page.goto("/owner/rentals");
    await page.getByText("Rental agreement and rent", { exact: true }).click();
    await page.getByText("Send rental proposal", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Agreement #1 · Proposed" })).toBeVisible();
    await page.goto("/rentals");
    await page.getByText("Rental agreement and rent", { exact: true }).click();
    await page.getByText("Accept rental terms", { exact: true }).click();
    await page.getByText("Confirm rental decision", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Agreement #1 · Accepted" })).toBeVisible();
    await page.goto("/owner/rentals");
    await page.getByText("Rental agreement and rent", { exact: true }).click();
    await page.getByText("Rent and deposit schedule", { exact: true }).click();
    await page.getByRole("button", { name: /Record payment/ }).click();
    await page.getByText("Confirm record", { exact: true }).click();
    await expect(page.getByText(/Owner recorded payment/)).toBeVisible();
    await page.getByText("Record history", { exact: true }).click();
    await expect(page.getByText(/Payment recorded/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
