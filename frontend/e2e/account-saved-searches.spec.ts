import { expect, test } from "./fixtures";

test("explicit transfer is available from a second browser without local storage", async ({ browser, baseURL }, testInfo) => {
  let saved: { id: number; name: string; path: string }[] = [];
  const first = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const second = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    for (const context of [first, second]) {
      await context.addInitScript(() => localStorage.setItem("staysphere_token", "same-account-token"));
      await context.route("**/api/properties?*", route => route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 12, has_next: false } }));
      await context.route("**/api/saved-searches", route => {
        if (route.request().method() === "PUT") {
          saved = [{ ...route.request().postDataJSON(), id: 1 }];
          return route.fulfill({ json: saved[0] });
        }
        return route.fulfill({ json: saved });
      });
      await context.route("**/api/saved-searches/1", route => { saved = []; return route.fulfill({ status: 204 }); });
    }
    const page = await first.newPage();
    await page.goto("/?city=Northport&offer_type=long_term&rooms=0");
    await page.getByLabel("Search name", { exact: true }).fill("Studio");
    await page.getByRole("button", { name: "Save current search", exact: true }).click();
    await page.getByRole("button", { name: "Account searches", exact: true }).click();
    await expect(page.getByText("No searches on your account yet.")).toBeVisible();
    expect(saved).toEqual([]);
    await page.getByRole("button", { name: "Save to account: Studio" }).click();
    await expect(page.getByText("Search saved to your account.")).toBeVisible();
    const remote = await second.newPage();
    await remote.goto("/");
    await remote.getByRole("button", { name: "Account searches", exact: true }).click();
    const panel = remote.getByRole("region", { name: "Account searches", exact: true });
    await expect(panel.getByRole("link", { name: "Studio" })).toHaveAttribute("href", "/?city=Northport&offer_type=long_term&rooms=0");
    expect(await remote.evaluate(() => localStorage.getItem("staysphere_saved_searches_v1"))).toBeNull();
    expect(await remote.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await panel.screenshot({ path: testInfo.outputPath("account-searches-mobile.png") });
    await panel.getByRole("button", { name: "Remove from account: Studio" }).click();
    await expect(panel.getByRole("link", { name: "Studio" })).toHaveCount(0);
    await page.getByRole("button", { name: "Refresh account searches" }).click();
    await expect(page.getByText("No searches on your account yet.")).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("staysphere_saved_searches_v1")!))).toHaveLength(1);
  } finally { await first.close(); await second.close(); }
});
