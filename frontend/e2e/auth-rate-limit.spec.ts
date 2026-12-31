import { expect, test } from "./fixtures";

test("recovery uses a fallback wait and editing email cannot bypass it", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/auth/password-reset/request", route => {
    attempts++;
    return route.fulfill({ status: 429, json: { detail: "limited" } });
  });
  await page.goto("/forgot-password");
  await page.clock.install();
  await page.getByLabel("Email address").fill("first@example.com");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText(/Retry available in 60 s/)).toBeVisible();
  await page.getByLabel("Email address").fill("second@example.com");
  await page.getByLabel("Email address").press("Enter");
  expect(attempts).toBe(1);
  await page.clock.fastForward(60000);
  await expect(page.getByRole("button", { name: "Send link" })).toBeEnabled();
  expect(attempts).toBe(1);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText(/Retry available in 60 s/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send link" })).toBeDisabled();
  expect(attempts).toBe(2);
});

for (const mobile of [false, true]) {
  test(`account verification budget keeps explicit retry on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 5, email: "guest@example.com", role: "customer", email_verified: false } }));
    let attempts = 0;
    await page.route("**/api/auth/email-verification/request", route => {
      attempts++;
      return attempts === 1
        ? route.fulfill({ status: 429, headers: { "Retry-After": "900" }, json: { detail: "Too many" } })
        : route.fulfill({ json: { message: "generic" } });
    });
    await page.goto("/verify-email");
    await page.clock.install();
    await page.getByRole("button", { name: "Send new link" }).click();
    await expect(page.getByRole("alert")).toContainText("Please wait 900 seconds");
    expect(attempts).toBe(1);
    await expect(page.getByRole("button", { name: "Send new link" })).toBeDisabled();
    await page.clock.fastForward(899000);
    await expect(page.getByRole("button", { name: "Send new link" })).toBeDisabled();
    expect(attempts).toBe(1);
    await page.clock.fastForward(1000);
    await expect(page.getByRole("button", { name: "Send new link" })).toBeEnabled();
    expect(attempts).toBe(1);
    await page.getByRole("button", { name: "Send new link" }).click();
    await expect(page.getByRole("status")).toContainText("spam folder");
    expect(attempts).toBe(2);
  });
  test(`rate limited recovery allows an explicit retry on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    let attempts = 0;
    await page.route("**/api/auth/password-reset/request", route => {
      attempts++;
      expect(route.request().postDataJSON()).toEqual({ email: "guest@example.com" });
      return attempts === 1
        ? route.fulfill({ status: 429, headers: { "Retry-After": "30" }, json: { detail: "Too many" } })
        : route.fulfill({ json: { message: "generic" } });
    });
    await page.goto("/forgot-password");
    await page.clock.install();
    await page.getByLabel("Email address").fill("guest@example.com");
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(page.getByRole("alert")).toContainText("Please wait 30 seconds");
    expect(attempts).toBe(1);
    await expect(page.getByLabel("Email address")).toHaveValue("guest@example.com");
    await expect(page.getByRole("button", { name: "Send link" })).toBeDisabled();
    await expect(page.getByText(/Retry available in 30 s/)).toBeVisible();
    await page.getByLabel("Email address").press("Enter");
    expect(attempts).toBe(1);
    await page.clock.fastForward(29000);
    await expect(page.getByRole("button", { name: "Send link" })).toBeDisabled();
    await page.clock.fastForward(1000);
    await expect(page.getByRole("button", { name: "Send link" })).toBeEnabled();
    await expect(page.getByRole("status")).toContainText("You can request a link again");
    expect(attempts).toBe(1);
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(page.getByRole("status")).toContainText("If an account exists");
    expect(attempts).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
