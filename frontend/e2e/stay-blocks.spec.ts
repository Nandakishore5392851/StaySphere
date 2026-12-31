import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

test("owner creates and removes a private block from the listing manager", async ({ page }, testInfo) => {
  const today = propertyToday();
  const listing = { id: 7, venue_id: 1, title: "My apartment", city: "Riverton", description: "An entire apartment for holidays and work.", offer_type: "short_stay", area_sqm: 50, rooms: 2, price_cents: 6500, currency: "EUR", contact_email: "owner@example.com", is_published: true, timezone: "Europe/Paris" };
  let blocked = false;
  let exports = 0;
  let subscribed = false;
  await page.route("**/api/owner/properties/7/occupancy-feed", route => {
    expect(route.request().headers().authorization).toBe("Bearer owner-session");
    if (route.request().method() === "POST") subscribed = true;
    if (route.request().method() === "DELETE") subscribed = false;
    return route.fulfill({ json: { active: subscribed, ...(route.request().method() === "POST" ? { path: "/occupancy-feeds/test-secret.ics" } : {}) } });
  });
  await page.addInitScript(() => localStorage.setItem("staysphere_token", "owner-session"));
  await page.route("**/api/owner/properties/7/occupancy.ics", route => {
    expect(route.request().headers().authorization).toBe("Bearer owner-session");
    exports++;
    return exports === 1 ? route.fulfill({ status: 503, json: { detail: "unavailable" } }) : route.fulfill({ contentType: "text/calendar", body: "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n" });
  });
  const block = { id: 1, venue_id: 1, check_in: today, check_out: shiftDate(today, 3), reason: "Renovation", active: true, created_at: new Date().toISOString() };
  const calendar = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${today.replaceAll("-", "")}\r\nDTEND;VALUE=DATE:${block.check_out.replaceAll("-", "")}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
  let imported = false;
  let conflictShown = false;
  let sourceExists = false;
  let sourceRevision = 0;
  let sourceOwned = false;
  let automatic = false;
  let connected = false;
  await page.route("**/api/owner/properties/7/occupancy-sources/4/sync", route => {
    if (route.request().method() === "POST") {
      const data = route.request().postDataJSON();
      if (data.action === "connect") { expect(data.url).toBe("https://calendar.example/automatic"); expect(data.allow_empty).toBe(false); connected = true; automatic = true; }
      if (data.action === "pause") automatic = false;
      if (data.action === "resume") automatic = true;
      if (data.action === "disconnect") { automatic = false; connected = false; }
    }
    return route.fulfill({ json: { available: true, configured: connected, enabled: automatic, allow_empty: false, running: false, overdue: false, next_run_at: null, last_attempt_at: null, last_success_at: null, last_status: connected ? "pending" : "unconfigured" } });
  });
  const emptyCalendar = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
  await page.route("**/api/owner/properties/7/occupancy-import**", route => {
    expect(route.request().headers().authorization).toBe("Bearer owner-session");
    const data = route.request().postDataJSON();
    const applied = !route.request().url().endsWith("/preview");
    if (data.source_id === 4) {
      const empty = data.content === emptyCalendar;
      const removed = empty && sourceOwned ? 1 : 0;
      if (applied) {
        expect(data.source_revision).toBe(sourceRevision);
        sourceRevision++; sourceOwned = !empty; blocked = !empty;
      }
      return route.fulfill({ json: { ranges: empty ? [] : [{ check_in: today, check_out: block.check_out, status: "ready" }], ignored: 0, clipped: 0, applied, created: applied && !empty ? 1 : 0, removed, removed_ranges: removed ? [{ check_in: today, check_out: block.check_out }] : [], source_revision: sourceRevision } });
    }
    expect(data).toEqual({ content: calendar });
    if (!applied && !conflictShown) {
      conflictShown = true;
      return route.fulfill({ json: { ranges: [{ check_in: today, check_out: block.check_out, status: "conflict", conflicts: [{ check_in: today, check_out: block.check_out, kind: "reservation" }] }], ignored: 0, clipped: 0, applied: false, created: 0 } });
    }
    if (applied) { blocked = true; imported = true; }
    return route.fulfill({ json: { ranges: [{ check_in: today, check_out: block.check_out, status: "ready" }], ignored: 0, clipped: 0, applied, created: applied ? 1 : 0 } });
  });
  await page.route("**/api/owner/properties/7/occupancy-sources", route => {
    const source = { id: 4, name: "Channel A", revision: sourceRevision, last_attempt_at: null, last_success_at: null, last_status: null };
    if (route.request().method() === "POST") { sourceExists = true; return route.fulfill({ json: source }); }
    return route.fulfill({ json: sourceExists ? [source] : [] });
  });
  await page.route("**/api/owner/properties/7/occupancy-import/history", route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: imported ? [{ id: 1, created_at: "2026-10-28T09:30:00Z", status: "applied", created: 1, existing: 0, conflicts: 0, ignored: 0, clipped: 0 }] : [] });
  });
  let fetches = 0;
  await page.route("**/api/owner/properties/7/occupancy-import/url", route => {
    expect(route.request().postDataJSON()).toEqual({ url: "https://calendar.example/availability?token=secret" });
    fetches++;
    return fetches === 1 ? route.fulfill({ status: 502, json: { detail: "Download failed" } }) : route.fulfill({ json: { content: calendar } });
  });
  await page.route("**/api/auth/me", route => route.fulfill({ json: { id: 1, email: "owner@example.com", role: "owner" } }));
  await page.route("**/api/venues", route => route.fulfill({ json: [] }));
  await page.route("**/api/promotions/active", route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/stats", route => route.fulfill({ json: { total_venues: 1, total_resources: 0, total_reservations: 0, total_revenue_cents: 0, reservations_by_status: {}, top_resources: [] } }));
  await page.route("**/api/owner/venues", route => route.fulfill({ json: [{ id: 1, name: "My property", address: "Downtown", owner_id: 1 }] }));
  await page.route("**/api/owner/resources", route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/reservations", route => route.fulfill({ json: [] }));
  await page.route("**/api/owner/properties?*", route => route.fulfill({ json: { items: [listing], total: 1, limit: 20, offset: 0, has_next: false } }));
  await page.route("**/api/owner/properties/7/stay-blocks?*", route => route.fulfill({ json: { items: blocked ? [block] : [], total: blocked ? 1 : 0, has_next: false } }));
  await page.route("**/api/owner/properties/7/stay-blocks", route => {
    expect(route.request().postDataJSON()).toMatchObject({ check_in: today, check_out: block.check_out, reason: block.reason });
    expect(route.request().postDataJSON().request_id).toMatch(/^[0-9a-f-]{36}$/);
    blocked = true; return route.fulfill({ status: 201, json: block });
  });
  await page.route("**/api/owner/properties/7/stay-blocks/1", route => { blocked = false; return route.fulfill({ status: 204 }); });
  await page.goto("/owner");
  await page.getByRole("button", { name: "Blocks: My apartment" }).click();
  expect(exports).toBe(0);
  await page.getByRole("button", { name: "Download availability (.ics)" }).click();
  await expect(page.getByRole("alert")).toContainText("Export failed");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download availability (.ics)" }).click();
  expect((await download).suggestedFilename()).toBe("staysphere-occupancy-7.ics");
  await expect(page.getByText(/Download started/)).toBeVisible();
  await expect(page.getByText(/without automatic sync/)).toBeVisible();
  await page.getByRole("button", { name: "Configure iCal subscription" }).click();
  await page.getByRole("button", { name: "Create subscription link" }).click();
  expect(subscribed).toBe(false);
  await page.getByRole("button", { name: "Confirm change", exact: true }).click();
  await expect(page.getByLabel("Secret subscription link")).toHaveValue(/\/api\/occupancy-feeds\/test-secret\.ics$/);
  await page.getByRole("button", { name: "Revoke subscription", exact: true }).click();
  expect(subscribed).toBe(true);
  await page.getByRole("button", { name: "Confirm change", exact: true }).click();
  await expect(page.getByText("Subscription is inactive.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Secret subscription link")).toHaveCount(0);
  await page.getByLabel("Block end").fill(block.check_out);
  await page.getByLabel("Private reason (optional)").fill(block.reason);
  await page.getByRole("button", { name: "Block dates" }).click();
  await expect(page.getByText("Active blocks: 1")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("owner-stay-blocks.png"), fullPage: true });
  await page.getByRole("button", { name: "Remove block" }).click();
  expect(blocked).toBe(true);
  await page.getByRole("button", { name: "Confirm removal" }).click();
  await expect(page.getByText("Active blocks: 0")).toBeVisible();
  await page.getByLabel("iCal file (.ics, up to 100 KB)").setInputFiles({ name: "availability.ics", mimeType: "text/calendar", buffer: Buffer.from(calendar) });
  await page.getByRole("button", { name: "Calendar import history" }).click();
  await expect(page.getByText("No import attempts recorded yet.")).toBeVisible();
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByText(/Reservation or preparation time:/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm block import" })).toBeDisabled();
  expect(blocked).toBe(false);
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByText(/New block/)).toBeVisible();
  expect(blocked).toBe(false);
  await page.getByRole("button", { name: "Confirm block import" }).click();
  await expect(page.getByText(/Import completed/)).toBeVisible();
  await expect(page.getByText("Active blocks: 1")).toBeVisible();
  await expect(page.getByText(/Import succeeded/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Blocks: My apartment" }).click();
  await page.getByRole("button", { name: "Calendar import history" }).click();
  await expect(page.getByText(/Import succeeded/)).toBeVisible();
  await expect(page.getByText(/New blocks: 1\. Already blocked: 0/)).toBeVisible();
  await page.getByLabel("Private iCal HTTPS link").fill("https://calendar.example/availability?token=secret");
  await page.getByRole("button", { name: "Fetch and preview link" }).click();
  await expect(page.getByRole("alert")).toContainText("Calendar could not be fetched");
  await page.getByRole("button", { name: "Fetch and preview link" }).click();
  await expect(page.getByText(/New block/)).toBeVisible();
  await expect(page.getByLabel("Private iCal HTTPS link")).toHaveValue("");
  await page.getByRole("button", { name: "Confirm block import" }).click();
  await expect(page.getByText(/Import completed/)).toBeVisible();
  expect(fetches).toBe(2);
  await page.getByRole("button", { name: "Remove block", exact: true }).click();
  await page.getByRole("button", { name: "Confirm removal", exact: true }).click();
  await expect(page.getByText("Active blocks: 0")).toBeVisible();
  await page.getByRole("button", { name: "Import by calendar source" }).click();
  await page.getByLabel("New source name (no link)").fill("Channel A");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByLabel("Source for this import")).toHaveValue("4");
  await page.getByLabel("iCal file (.ics, up to 100 KB)").setInputFiles({ name: "channel.ics", mimeType: "text/calendar", buffer: Buffer.from(calendar) });
  await page.getByRole("button", { name: "Preview import" }).click();
  await page.getByRole("button", { name: "Confirm block import" }).click();
  await expect(page.getByText("Active blocks: 1")).toBeVisible();
  await page.getByLabel("iCal file (.ics, up to 100 KB)").setInputFiles({ name: "channel-empty.ics", mimeType: "text/calendar", buffer: Buffer.from(emptyCalendar) });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByLabel("Source blocks to remove")).toBeVisible();
  expect(blocked).toBe(true);
  await page.getByRole("button", { name: "Confirm block import" }).click();
  await expect(page.getByText("Active blocks: 0")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("owner-calendar-import.png"), fullPage: true });
  await page.getByRole("button", { name: "Configure automatic refresh" }).click();
  await page.getByLabel("HTTPS link for automatic refresh").fill("https://calendar.example/automatic");
  await page.getByRole("button", { name: "Connect and enable auto-sync" }).click();
  expect(connected).toBe(false);
  await page.getByRole("button", { name: "Confirm auto-sync setting" }).click();
  await expect(page.getByText(/Auto-sync is enabled/)).toBeVisible();
  await expect(page.getByLabel("HTTPS link for automatic refresh")).toHaveValue("");
  await page.getByRole("button", { name: "Pause auto-sync" }).click();
  await expect(page.getByText(/Auto-sync is paused/)).toBeVisible();
  await page.getByRole("button", { name: "Resume auto-sync" }).click();
  await expect(page.getByText(/Auto-sync is enabled/)).toBeVisible();
  await page.getByRole("button", { name: "Remove saved link" }).click();
  expect(connected).toBe(true);
  await page.getByRole("button", { name: "Confirm auto-sync setting" }).click();
  await expect(page.getByText(/Auto-sync is not configured/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("owner-calendar-automatic.png"), fullPage: true });
});
