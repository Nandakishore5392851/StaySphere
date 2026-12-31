import { expect, test } from "./fixtures";
import { propertyToday, shiftDate } from "../src/stay-types";

for (const detailPage of [false, true]) {
test(`guest quotes, reserves, views and cancels from ${detailPage ? "listing page" : "catalog"}`, async ({ page }, testInfo) => {
  const today = propertyToday();
  const arrival = shiftDate(today, 3);
  const departure = shiftDate(today, 6);
  const property = { maximum_nights: 3, id: 4, venue_id: 1, title: "Mountain apartment", city: "Pine Ridge", description: "Entire apartment for a family vacation.", offer_type: "short_stay", area_sqm: 50, rooms: 2, price_cents: 6500, currency: "EUR", contact_email: "host@example.com", is_published: true, booking_enabled: true, max_guests: 4, minimum_nights: 2, check_in_time: "15:00", check_out_time: "10:30", timezone: "Europe/Paris" };
  let confirmed = false;
  let cancelled = false;
  const reservation = () => ({ id: 9, property_id: 4, title: property.title, city: property.city, contact_email: property.contact_email, timezone: property.timezone, check_in_time: property.check_in_time, check_out_time: property.check_out_time, check_in: arrival, check_out: departure, guests: 2, status: cancelled ? "cancelled" : "confirmed", nightly_rate_cents: 6500, total_cents: 19500, currency: "EUR", payment_method: "pay_on_arrival", created_at: new Date().toISOString() });
  await page.route("**/api/properties?*", route => route.fulfill({ json: { items: [property], total: 1, limit: 12, offset: 0, has_next: false } }));
  await page.route("**/api/properties/4/calendar?*", route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { start: params.get("start"), end: params.get("end"), occupied: confirmed && !cancelled ? [{ check_in: arrival, check_out: departure }] : [] } });
  });
  await page.route("**/api/properties/4/stay-quote", route => {
    expect(route.request().postDataJSON()).toEqual({ check_in: arrival, check_out: departure, guests: 2 });
    return route.fulfill({ json: { nights: 3, nightly_rate_cents: 6500, total_cents: 19500, currency: "EUR", check_in_time: "15:00", check_out_time: "10:30", timezone: "Europe/Paris", payment_method: "pay_on_arrival" } });
  });
  await page.route("**/api/properties/4/stays", route => {
    expect(route.request().postDataJSON()).toMatchObject({ expected_total_cents: 19500, expected_currency: "EUR", expected_check_in_time: "15:00", expected_check_out_time: "10:30", expected_timezone: "Europe/Paris", check_in: arrival, check_out: departure, guests: 2 });
    confirmed = true;
    return route.fulfill({ status: 201, json: reservation() });
  });
  await page.route("**/api/stays/mine?*", route => route.fulfill({ json: { items: confirmed ? [reservation()] : [], total: confirmed ? 1 : 0, has_next: false } }));
  await page.route("**/api/stays/9/cancel", route => { cancelled = true; return route.fulfill({ json: reservation() }); });
  await page.route("**/api/properties/4", route => route.fulfill({ json: property }));
  await page.goto(detailPage ? "/properties/4" : "/");
  if (!detailPage) await page.getByRole("button", { name: "Details: Mountain apartment" }).click();
  await page.getByLabel("Check-in", { exact: true }).fill(arrival);
  await expect(page.getByLabel("Check-out", { exact: true })).toHaveAttribute("max", departure);
  await page.getByLabel("Check-out", { exact: true }).fill(departure);
  await page.getByLabel("Guests", { exact: true }).fill("2");
  await expect(page.getByText(/Check-in from 15:00/)).toBeVisible();
  await page.getByRole("button", { name: "Check availability and price" }).click();
  await expect(page.getByText(/Total/).last()).toContainText("195");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("nightly-booking-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Confirm reservation" }).click();
  await expect(page.getByText(/Reservation confirmed/)).toBeVisible();
  await page.getByRole("link", { name: /View your stays/ }).click();
  await expect(page.getByRole("heading", { name: property.title })).toBeVisible();
  await expect(page.getByText(/Check-in from 15:00/)).toContainText("Check-out by 10:30 (Europe/Paris)");
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByText("#9 · Cancelled")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("nightly-stay-cancelled.png"), fullPage: true });
});

}
