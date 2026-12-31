import { expect, test } from "./fixtures";

for (const mobile of [false, true]) {
  test(`customer guide is discoverable and usable on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 664 });
    await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [], total: 0, limit: 12, offset: 0, has_next: false } }));
    await page.goto("/");
    await page.getByRole("link", { name: "How does StaySphere work?", exact: true }).click();
    await expect(page).toHaveURL(/\/help$/);
    await expect(page).toHaveTitle("How StaySphere works | StaySphere");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByText("Payment is made on site.", { exact: true })).toBeVisible();
    const question = page.getByText("How do I cancel or change dates?", { exact: true });
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/The existing reservation stays active/)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/The existing reservation stays active/)).not.toBeVisible();
    await page.getByRole("link", { name: "Rentals & sales", exact: true }).click();
    await page.getByText("Does sending an inquiry reserve the apartment?", { exact: true }).click();
    await expect(page.getByText(/An inquiry starts a conversation/)).toBeVisible();
    await expect(page.getByRole("link", { name: "My rental inquiries", exact: true })).toHaveAttribute("href", "/rentals");
    await expect(page.getByRole("link", { name: "My purchase inquiries", exact: true })).toHaveAttribute("href", "/sales");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Back to property listings" }).click();
    await expect(page.getByRole("heading", { name: /waiting is/i })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("guide supports a direct trailing-slash link, skip navigation and account recovery", async ({ page }) => {
  await page.goto("/help/");
  await expect(page.getByRole("heading", { name: "How does StaySphere work?", exact: true })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.getByText("I cannot access my account or verify my email", { exact: true }).click();
  await page.getByRole("link", { name: "Reset password" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByLabel("Email address")).toBeVisible();
});
