import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [], total: 0, limit: 12, offset: 0, has_next: false } }));
  await page.route("**/api/venues", route => route.fulfill({ json: [] }));
  await page.route("**/api/promotions/active", route => route.fulfill({ json: [] }));
  await page.route("**/api/auth/me", route => route.fulfill({ status: 401, json: { detail: "Not signed in" } }));
});

for (const mobile of [false, true]) {
  test(`cancelled Google return is visible and offers email recovery on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 664 });
    await page.goto("/#auth_error=Google%20login%20was%20cancelled");
    await expect(page.getByRole("alert")).toContainText("Google sign-in was cancelled");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Sign in with email" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await page.getByRole("button", { name: mobile ? "Register" : "Sign in", exact: true }).click();
    if (mobile) await page.getByRole("button", { name: "Already have an account? Sign in" }).click();
    await expect(page.getByRole("dialog", { name: "Account access" })).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByText("Google sign-in was cancelled", { exact: false })).toHaveCount(0);
  });
}

test("expired state offers a fresh configured Google flow only after a click", async ({ page }) => {
  await page.route("**/api/auth/providers", route => route.fulfill({ json: { google: true } }));
  let starts = 0;
  await page.route("**/api/auth/google/login", route => {
    starts++;
    return route.fulfill({ contentType: "text/html", body: "<h1>New OAuth flow</h1>" });
  });
  await page.goto("/#auth_error=Invalid%20Google%20login%20state");
  await expect(page.getByRole("alert")).toContainText("expired or the link is no longer valid");
  const google = page.getByRole("button", { name: "Sign in with Google" });
  await expect(google).toBeVisible();
  expect(starts).toBe(0);
  await google.click();
  await expect(page.getByRole("heading", { name: "New OAuth flow" })).toBeVisible();
  expect(starts).toBe(1);
});

test("unknown provider text is not displayed and dismissal preserves an existing session", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("staysphere_token", "existing-session"));
  const diagnostic = '<script>secret-provider-diagnostic</script>';
  await page.goto(`/#auth_error=${encodeURIComponent(diagnostic)}`);
  await expect(page.getByRole("alert")).toHaveText("Google sign-in failed. Try again or sign in with your email address.");
  expect(await page.locator("body").innerText()).not.toContain("secret-provider-diagnostic");
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("button", { name: "Dismiss notice" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("staysphere_token"))).toBe("existing-session");
  await page.reload();
  await expect(page.getByRole("heading", { name: /waiting is/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Google sign-in", exact: true })).toHaveCount(0);
});
