import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";
import SaleInquiryForm from "./SaleInquiryForm";
import RentalInquiriesPage from "./RentalInquiriesPage";
import { viewingCalendar } from "./calendar-export";
import type { SaleInquiry } from "./rental-types";

vi.mock("./api", () => ({ api: { createSaleInquiry: vi.fn(), saleInquiries: vi.fn(), updateSaleInquiry: vi.fn() }, ApiError: class extends Error {} }));
const property = { id: 7, venue_id: 1, title: "Apartment for sale", description: "Apartment with a balcony in the city center.", city: "Riverton", offer_type: "sale" as const, area_sqm: 50, rooms: 2, price_cents: 15000000, currency: "EUR" as const, contact_email: "owner@example.com", is_published: true };
const inquiry: SaleInquiry = { id: 1, property_id: 7, title: property.title, asking_price_cents: property.price_cents, currency: "EUR", message: "I am interested in viewing the apartment.", owner_reply: "See you by the entrance.", viewing_at: "2030-09-25T12:00:00Z", status: "viewing_proposed", version: 2, created_at: "2030-09-01T12:00:00Z" };
beforeEach(() => { vi.resetAllMocks(); vi.mocked(api.saleInquiries).mockResolvedValue({ items: [inquiry], total: 1, has_next: false }); vi.mocked(api.updateSaleInquiry).mockResolvedValue(inquiry); });

it("retries a purchase inquiry with the same ID and without rental terms", async () => {
  vi.mocked(api.createSaleInquiry).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(inquiry);
  const user = userEvent.setup();
  render(<SaleInquiryForm property={property} />);
  expect(screen.queryByLabelText("Preferred move-in")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Send purchase inquiry" }));
  expect(screen.getByLabelText("Message to seller")).toHaveFocus();
  expect(screen.getByLabelText("Message to seller")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("Message to seller")).toHaveAccessibleDescription(/Enter a message between 10 and 3000/);
  expect(api.createSaleInquiry).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Message to seller"), inquiry.message);
  await user.click(screen.getByRole("button", { name: "Send purchase inquiry" }));
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "Send purchase inquiry" }));
  await screen.findByText("Purchase inquiry sent");
  const calls = vi.mocked(api.createSaleInquiry).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0]).toEqual([7, { message: inquiry.message, request_id: expect.any(String) }]);
  expect(screen.getByRole("link", { name: "My purchase inquiries" })).toHaveAttribute("href", "/sales");
});

it("shows total asking price and confirms the displayed sales viewing version", async () => {
  const user = userEvent.setup();
  render(<RentalInquiriesPage sale />);
  await screen.findByRole("heading", { name: property.title });
  expect(screen.queryByText(/month|Preferred move-in/)).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Buyer message" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Accept time" }));
  await waitFor(() => expect(api.updateSaleInquiry).toHaveBeenCalledWith(1, { action: "confirm", version: 2 }));
  expect(api.saleInquiries).toHaveBeenCalledWith(false, 0);
});

it("lets the seller propose a viewing through the sales API", async () => {
  const user = userEvent.setup();
  render(<RentalInquiriesPage owner sale />);
  expect(await screen.findByLabelText("Reply to buyer")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Propose viewing time (optional)"), { target: { value: "2030-09-26T14:00" } });
  await user.click(screen.getByRole("button", { name: "Send viewing proposal" }));
  await waitFor(() => expect(api.updateSaleInquiry).toHaveBeenCalledWith(1, { action: "propose", version: 2, owner_reply: inquiry.owner_reply, viewing_at: new Date("2030-09-26T14:00").toISOString() }));
  expect(api.saleInquiries).toHaveBeenCalledWith(true, 0);
});

it("exports a confirmed sales viewing with an identity separate from rentals", () => {
  expect(viewingCalendar(inquiry, "https://staysphere.example")).toBeNull();
  const confirmed = { ...inquiry, status: "viewing_confirmed" as const };
  const file = viewingCalendar(confirmed, "https://staysphere.example")!;
  expect(file.filename).toBe("staysphere-sale-viewing-1.ics");
  expect(file.contents).toContain("UID:sale-viewing-1@staysphere.example");
  expect(file.contents).toContain("URL:https://staysphere.example/sales");
  expect(viewingCalendar(confirmed, "https://staysphere.example", true)!.contents).toContain("URL:https://staysphere.example/owner/sales");
});
