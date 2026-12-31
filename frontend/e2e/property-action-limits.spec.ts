import { expect, test } from "./fixtures";

for (const mobile of [false, true]) {
  test(`limited chat preserves draft and retries on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const inquiry = { id: 7, property_id: 1, title: "Apartment for rent", monthly_price_cents: 60000, currency: "EUR", move_in: "2035-10-01", duration_months: 12, message: "I would like to view the apartment.", owner_reply: "", viewing_at: null, status: "open", version: 1, created_at: "2030-01-01T12:00:00Z", unread_count: 0 };
    await page.route(/\/api\/rental-inquiries\/mine\?/, route => route.fulfill({ json: { items: [inquiry], total: 1, has_next: false } }));
    const submissions: unknown[] = [];
    const messages: object[] = [];
    await page.route("**/api/rental-inquiries/7/messages", route => {
      if (route.request().method() !== "POST") return route.fulfill({ json: { items: messages, has_more: false, next_before_id: null, unread_count: 0 } });
      const body = route.request().postDataJSON();
      submissions.push(body);
      if (submissions.length === 1) return route.fulfill({ status: 429, headers: { "Retry-After": "45" }, json: { detail: "limited" } });
      const message = { id: 1, sender: "tenant", kind: "message", body: body.body, viewing_at: null, created_at: "2030-01-01T12:00:00Z", read_at: null };
      messages.push(message);
      return route.fulfill({ status: 201, json: message });
    });
    await page.goto("/rentals");
    await page.getByRole("button", { name: /Open conversation/ }).click();
    await page.getByLabel("New message").fill("Would Saturday work for you?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("alert")).toContainText("Please wait 45 seconds");
    await expect(page.getByLabel("New message")).toHaveValue("Would Saturday work for you?");
    expect(submissions).toHaveLength(1);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("list", { name: "Conversation history" })).toContainText("Would Saturday work for you?");
    expect(submissions[0]).toEqual(submissions[1]);
    await expect(page.getByLabel("New message")).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
