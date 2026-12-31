import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";
import PropertyManager from "./PropertyManager";
import PropertyCard from "./PropertyCard";
import StayBooking from "./StayBooking";
import type { PropertyListing } from "./property-types";
import { propertyToday, shiftDate } from "./stay-types";

vi.mock("./api", () => ({ api: { ownerProperties: vi.fn(), updateProperty: vi.fn(), stayCalendar: vi.fn(), stayQuote: vi.fn(), createStay: vi.fn() }, ApiError: class extends Error {} }));
const today = propertyToday();
const start = shiftDate(today, 3);
const end = shiftDate(today, 5);
const listing: PropertyListing = { id: 7, venue_id: 1, title: "Apartment with seasonal pricing", description: "A comfortable apartment in the city center with a terrace.", city: "Riverton", offer_type: "short_stay", area_sqm: 60, rooms: 2, price_cents: 6500, currency: "EUR", contact_email: "owner@example.com", is_published: true, booking_enabled: true, seasonal_rates: [{ start, end, price_cents: 10000, label: "Peak season" }] };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.ownerProperties).mockResolvedValue({ items: [listing], total: 1, offset: 0, limit: 20, has_next: false });
  vi.mocked(api.updateProperty).mockResolvedValue(listing);
  vi.mocked(api.stayCalendar).mockResolvedValue({ start, end, occupied: [] });
});
function manager() { return render(<PropertyManager venues={[{ id: 1, name: "Apartment", description: null, address: "Downtown", owner_id: 1 }]} />); }

it("rejects overlapping owner periods then saves adjacent periods in cents", async () => {
  const user = userEvent.setup(); manager();
  await user.click(await screen.findByRole("button", { name: `Edit: ${listing.title}` }));
  expect(screen.getByLabelText("Seasonal nightly rate")).toHaveValue(100);
  await user.click(screen.getByRole("button", { name: "Add seasonal period" }));
  fireEvent.change(screen.getAllByLabelText("First night")[1], { target: { value: start } });
  fireEvent.change(screen.getAllByLabelText("End date (excluded)")[1], { target: { value: shiftDate(end, 2) } });
  await user.type(screen.getAllByLabelText("Seasonal nightly rate")[1], "85.25");
  await user.click(screen.getByRole("button", { name: "Save listing" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("cannot overlap");
  expect(api.updateProperty).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText("First night")[1], { target: { value: end } });
  await user.click(screen.getByRole("button", { name: "Save listing" }));
  await waitFor(() => expect(api.updateProperty).toHaveBeenCalledWith(7, expect.objectContaining({ seasonal_rates: [...listing.seasonal_rates!, { start: end, end: shiftDate(end, 2), price_cents: 8525, label: "" }] })));
});

it("clears seasons when switching from nightly stays to sale", async () => {
  const user = userEvent.setup(); manager();
  await user.click(await screen.findByRole("button", { name: `Edit: ${listing.title}` }));
  await user.selectOptions(screen.getByLabelText("Offer type"), "sale");
  expect(screen.queryByRole("button", { name: "Add seasonal period" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Save listing" }));
  await waitFor(() => expect(api.updateProperty).toHaveBeenCalledWith(7, expect.objectContaining({ offer_type: "sale", seasonal_rates: [] })));
});

it("confirms the server's itemized quote and retains its breakdown after booking", async () => {
  const prices = [{ date: start, price_cents: 10000 }, { date: shiftDate(start, 1), price_cents: 6500 }];
  vi.mocked(api.stayQuote).mockResolvedValue({ nights: 2, nightly_prices: prices, nightly_rate_cents: 6500, total_cents: 16500, currency: "EUR", timezone: "Europe/Paris", payment_method: "pay_on_arrival" });
  vi.mocked(api.createStay).mockResolvedValue({ ...listing, id: 42, property_id: 7, check_in: start, check_out: end, guests: 1, status: "confirmed", nightly_prices: prices, nightly_rate_cents: 6500, total_cents: 16500, created_at: new Date().toISOString(), timezone: "Europe/Paris", payment_method: "pay_on_arrival" });
  const user = userEvent.setup(); render(<StayBooking property={listing} initialDates={{ check_in: start, check_out: end, guests: 1 }} />);
  await user.click(screen.getByRole("button", { name: "Check availability and price" }));
  await user.click(await screen.findByText("Nightly breakdown (2)"));
  expect(screen.getByRole("table")).toHaveTextContent("100.00");
  expect(screen.getByRole("table")).toHaveTextContent("65.00");
  await user.click(screen.getByRole("button", { name: "Confirm reservation" }));
  await screen.findByText(/Reservation confirmed/);
  expect(api.createStay).toHaveBeenCalledWith(7, expect.objectContaining({ expected_total_cents: 16500, expected_nightly_prices: prices }));
  expect(screen.getByText("Nightly breakdown (2)")).toBeInTheDocument();
});

it("shows the date search total instead of multiplying the base rate", () => {
  render(<PropertyCard property={{ ...listing, stay_total_cents: 16500 }} stayDates={{ check_in: start, check_out: end, guests: 1 }} />);
  expect(screen.getByText(/165\.00/)).toBeVisible();
  expect(screen.getByText(/\/ stay/)).toBeVisible();
  expect(screen.queryByText(/^65\.00/)).not.toBeInTheDocument();
});
