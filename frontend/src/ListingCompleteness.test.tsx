import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import PropertyManager from "./PropertyManager";
import { api } from "./api";
import type { PropertyListing } from "./property-types";

vi.mock("./api", () => ({ api: { ownerProperties: vi.fn(), ownerPhotos: vi.fn(), updateProperty: vi.fn() }, ApiError: class extends Error {} }));
const listing: PropertyListing = { id: 7, venue_id: 1, title: "Apartment for rent", description: "Comfortable apartment in the city center.", city: "Riverton", offer_type: "long_term", area_sqm: 60, rooms: 2, price_cents: 85000, currency: "EUR", contact_email: "owner@example.com", is_published: true, photos: [], deposit_cents: 0, monthly_bills_cents: 0 };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.ownerProperties).mockResolvedValue({ items: [listing], total: 1, limit: 20, offset: 0, has_next: false });
  vi.mocked(api.ownerPhotos).mockResolvedValue([]);
  vi.mocked(api.updateProperty).mockResolvedValue(listing);
});
async function open() {
  const user = userEvent.setup();
  render(<PropertyManager venues={[{ id: 1, name: "Venue", description: null, address: "Center", owner_id: 1 }]} />);
  await user.click(await screen.findByRole("button", { name: "Edit: Apartment for rent" }));
  return user;
}
it("focuses missing fields, updates unsaved hints and treats zero rental costs as supplied", async () => {
  const user = await open();
  const hints = within(screen.getByRole("complementary", { name: "Listing recommendations" }));
  expect(hints.queryByText(/Specify deposit/)).not.toBeInTheDocument();
  expect(hints.queryByText(/Specify estimated monthly/)).not.toBeInTheDocument();
  await user.click(hints.getByRole("button", { name: "Specify heating" }));
  expect(screen.getByLabelText("Heating")).toHaveFocus();
  await user.selectOptions(screen.getByLabelText("Heating"), "gas");
  expect(hints.queryByText("Specify heating")).not.toBeInTheDocument();
  await user.clear(screen.getByLabelText("Deposit"));
  expect(hints.getByText(/Specify deposit/)).toBeVisible();
  await user.type(screen.getByLabelText("Deposit"), "0");
  expect(hints.queryByText(/Specify deposit/)).not.toBeInTheDocument();
  expect(api.updateProperty).not.toHaveBeenCalled();
});
it("shows completion for supplied recommendations and resets when opening a new listing", async () => {
  vi.mocked(api.ownerProperties).mockResolvedValue({ items: [{ ...listing, offer_type: "sale", property_type: "apartment", neighborhood: "Center", heating: "gas", furnishing: "unfurnished", photos: [{ id: 1, property_id: 7, position: 0, width: 800, height: 600 }] }], total: 1, limit: 20, offset: 0, has_next: false });
  const user = await open();
  expect(screen.getByText("All recommended details and photos have been added.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "New listing" }));
  expect(screen.queryByText("All recommended details and photos have been added.")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Specify heating" })).toBeVisible();
});
it("hides rental hints for sale and short stays and permits saving with optional hints", async () => {
  const user = await open();
  expect(screen.getByText("Specify pets policy")).toBeVisible();
  for (const type of ["short_stay", "sale"]) {
    await user.selectOptions(screen.getByLabelText("Offer type"), type);
    expect(screen.queryByText("Specify pets policy")).not.toBeInTheDocument();
  }
  await user.click(screen.getByRole("button", { name: "Save listing" }));
  expect(api.updateProperty).toHaveBeenCalledWith(7, expect.objectContaining({ offer_type: "sale", is_published: true }));
});
it("opens photo management without submitting the form and explains first-save uploads", async () => {
  const user = await open();
  await user.click(screen.getByRole("button", { name: "Add photos" }));
  expect(await screen.findByRole("region", { name: "Photos: Apartment for rent" })).toBeVisible();
  expect(api.updateProperty).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "New listing" }));
  expect(screen.getByText("You can add photos after saving the listing for the first time.")).toBeVisible();
  expect(screen.getByText("Add a contact email address")).toBeVisible();
});
