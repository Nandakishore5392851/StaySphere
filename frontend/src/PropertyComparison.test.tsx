import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import PropertyComparison from "./PropertyComparison";
import { comparisonRestriction } from "./property-comparison";
import type { PropertyListing } from "./property-types";

const listing: PropertyListing = { id: 1, venue_id: 1, title: "Apartment A", description: "Apartment in the city center", city: "Riverton", offer_type: "long_term", area_sqm: 40, rooms: 0, price_cents: 50000, currency: "EUR", contact_email: "owner@example.com", is_published: true, deposit_cents: 0, has_parking: false, floor: 0 };
it("rejects mixed offers, mixed currencies and a fourth listing but always allows removal", () => {
  expect(comparisonRestriction([listing], { ...listing, id: 2, currency: "GBP" })).not.toBe("");
  expect(comparisonRestriction([listing], { ...listing, id: 2, offer_type: "sale" })).not.toBe("");
  const items = [listing, { ...listing, id: 2 }, { ...listing, id: 3 }];
  expect(comparisonRestriction(items, { ...listing, id: 4 })).not.toBe("");
  expect(comparisonRestriction(items, listing)).toBe("");
});
it("compares rental facts without confusing zero, false or missing information", async () => {
  const user = userEvent.setup();
  const remove = vi.fn();
  const clear = vi.fn();
  render(<PropertyComparison items={[listing, { ...listing, id: 2, title: "Apartment B", deposit_cents: null, has_parking: null }]} onRemove={remove} onClear={clear} />);
  await user.click(screen.getByRole("button", { name: "Show comparison" }));
  const deposit = screen.getByRole("rowheader", { name: "Deposit" }).closest("tr")!;
  expect(deposit).toHaveTextContent("0.00");
  expect(deposit).toHaveTextContent("Not specified");
  const parking = screen.getByRole("rowheader", { name: "Parking" }).closest("tr")!;
  expect(within(parking).getByText("No")).toBeVisible();
  expect(within(parking).getByText("Not specified")).toBeVisible();
  expect(screen.getByRole("link", { name: "Apartment B" })).toHaveAttribute("href", "/properties/2");
  await user.click(screen.getByRole("button", { name: "Remove from comparison: Apartment A" }));
  expect(remove).toHaveBeenCalledWith(1);
  await user.click(screen.getByRole("button", { name: "Clear comparison" }));
  expect(clear).toHaveBeenCalledOnce();
});
it("labels nightly prices as base rates even when selected from dated results", async () => {
  const user = userEvent.setup();
  render(<PropertyComparison items={[{ ...listing, offer_type: "short_stay", stay_total_cents: 999999 }, { ...listing, id: 2, offer_type: "short_stay" }]} onRemove={vi.fn()} onClear={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Show comparison" }));
  expect(screen.getByRole("rowheader", { name: "Base price / night" })).toBeVisible();
  expect(screen.getByText(/seasonal pricing and availability/)).toBeVisible();
  expect(screen.queryByRole("rowheader", { name: "Deposit" })).not.toBeInTheDocument();
});
