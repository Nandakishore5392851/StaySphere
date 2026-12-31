import { expect, test } from "./fixtures";

for (const mobile of [false, true]) {
  test(`verification follows account changes on ${mobile ? "mobile" : "desktop"}`, async ({ page, context }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await context.route("**/api/auth/me", route => {
      const token = route.request().headers().authorization;
      return token ? route.fulfill({ json: { id: token === "Bearer verified" ? 1 : 2, email_verified: token === "Bearer verified" } })
        : route.fulfill({ status: 401, json: { detail: "unauthorized" } });
    });
    let sends = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/auth/email-verification/request", async route => {
      sends++;
      await pending;
      await route.fulfill({ status: 429, headers: { "Retry-After": "120" }, json: { detail: "limited" } });
    });
    await page.goto("/verify-email");
    const other = await context.newPage();
    await other.goto("/help");
    await other.evaluate(() => localStorage.setItem("staysphere_token", "verified"));
    await expect(page.getByRole("status")).toContainText("Email address verified");
    await other.evaluate(() => localStorage.setItem("staysphere_token", "unverified"));
    const resend = page.getByRole("button", { name: "Send new link" });
    await expect(resend).toBeEnabled();
    expect(sends).toBe(0);
    const requested = page.waitForRequest("**/api/auth/email-verification/request");
    await resend.click();
    await requested;
    await other.evaluate(() => localStorage.setItem("staysphere_token", "replacement"));
    await expect(resend).toBeEnabled();
    const response = page.waitForResponse("**/api/auth/email-verification/request");
    release();
    await response;
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(resend).toBeEnabled();
    await other.evaluate(() => localStorage.removeItem("staysphere_token"));
    await expect(page.getByText("Sign in to request a new link for your account.")).toBeVisible();
    await expect(resend).toHaveCount(0);
    expect(sends).toBe(1);
  });

  test(`verification status refresh recovers and detects another tab on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    let state: "error" | "unverified" | "verified" | "guest" = "error";
    let sends = 0;
    await page.route("**/api/auth/me", route => state === "error" || state === "guest"
      ? route.fulfill({ status: state === "guest" ? 401 : 503, json: { detail: "unavailable" } })
      : route.fulfill({ json: { id: 5, email: "guest@example.com", role: "customer", email_verified: state === "verified" } }));
    await page.route("**/api/auth/email-verification/request", route => { sends++; return route.fulfill({ json: { message: "generic" } }); });
    await page.goto("/verify-email");
    await expect(page.getByRole("alert")).toContainText("Unable to load account");
    const refresh = page.getByRole("button", { name: "Check verification status" });
    state = "unverified";
    await refresh.click();
    const resend = page.getByRole("button", { name: "Send new link" });
    await expect(resend).toBeEnabled();
    expect(sends).toBe(0);
    await resend.click();
    await expect(resend).toBeDisabled();
    await refresh.click();
    await expect(resend).toBeDisabled();
    expect(sends).toBe(1);
    state = "verified";
    await refresh.click();
    await expect(page.getByRole("status")).toContainText("Email address verified");
    await expect(resend).toHaveCount(0);
    await expect(refresh).toBeFocused();
    state = "guest";
    await refresh.click();
    await expect(page.getByText("Sign in to request a new link for your account.")).toBeVisible();
    await expect(resend).toHaveCount(0);
    expect(sends).toBe(1);
  });
}

test("resend respects server cooldown without automatically sending again", async ({ page }) => {
  await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 5, email: "guest@example.com", role: "customer", email_verified: false } }));
  let requests = 0;
  await page.route("**/api/auth/email-verification/request", route => {
    requests++;
    return requests === 1
      ? route.fulfill({ status: 429, headers: { "Retry-After": "120" }, json: { detail: "limited" } })
      : route.fulfill({ json: { message: "generic" } });
  });
  await page.goto("/verify-email");
  await page.clock.install();
  const resend = page.getByRole("button", { name: "Send new link" });
  await resend.click();
  await expect(page.getByRole("alert")).toContainText("120 seconds");
  await page.clock.fastForward(60000);
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(60000);
  await expect(resend).toBeEnabled();
  expect(requests).toBe(1);
  await resend.click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(resend).toBeDisabled();
  expect(requests).toBe(2);
});

for (const mobile of [false, true]) {
  test(`email verification on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 5, email: "guest@example.com", role: "customer", email_verified: false } }));
    let requests = 0;
    await page.route("**/api/auth/email-verification/request", route => { requests++; return route.fulfill({ json: { message: "generic" } }); });
    const token = "a".repeat(43);
    let confirmations = 0;
    await page.route("**/api/auth/email-verification/confirm", route => {
      expect(route.request().postDataJSON()).toEqual({ token });
      confirmations++;
      return route.fulfill({ json: { message: "ok" } });
    });
    await page.goto("/verify-email");
    await page.clock.install();
    await page.getByRole("button", { name: "Send new link" }).click();
    await expect(page.getByRole("status")).toContainText("spam folder");
    await expect(page.getByRole("button", { name: "Send new link" })).toBeDisabled();
    await page.clock.fastForward(59000);
    await expect(page.getByRole("button", { name: "Send new link" })).toBeDisabled();
    expect(requests).toBe(1);
    await page.clock.fastForward(1000);
    await expect(page.getByText("You can request a new link now.")).toBeVisible();
    await page.getByRole("button", { name: "Send new link" }).click();
    await expect(page.getByRole("button", { name: "Send new link" })).toBeDisabled();
    expect(requests).toBe(2);
    await page.goto(`/verify-email${mobile ? "/" : ""}#token=${token}`);
    await expect(page).toHaveURL(/\/verify-email\/?$/);
    expect(confirmations).toBe(0);
    await page.getByRole("button", { name: "Verify email" }).click();
    await expect(page.getByRole("status")).toContainText("Email address verified");
    expect(confirmations).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
