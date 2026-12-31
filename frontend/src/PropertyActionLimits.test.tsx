import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";
import RentalInquiryForm from "./RentalInquiryForm";
import SaleInquiryForm from "./SaleInquiryForm";
import PropertyReportForm from "./PropertyReportForm";
import PropertyPhotoManager from "./PropertyPhotoManager";

vi.mock("./api", async importOriginal => ({ ...await importOriginal<typeof import("./api")>(), api: {
  createRentalInquiry: vi.fn(), createSaleInquiry: vi.fn(), reportProperty: vi.fn(), ownerPhotos: vi.fn(), uploadPropertyPhoto: vi.fn(),
} }));
const property = { id: 1, venue_id: 1, title: "Apartment", description: "Apartment in the city center", city: "Riverton", offer_type: "long_term" as const, area_sqm: 50, rooms: 2, price_cents: 60000, currency: "EUR" as const, contact_email: "owner@example.com", is_published: true };
beforeEach(() => vi.resetAllMocks());

it.each([false, true])("keeps inquiry input and request IDs after a rate limit (sale=%s)", async sale => {
  const send = sale ? api.createSaleInquiry : api.createRentalInquiry;
  vi.mocked(send).mockRejectedValue(new ApiError("limited", 429, 60));
  render(sale ? <SaleInquiryForm property={{ ...property, offer_type: "sale" }} /> : <RentalInquiryForm property={property} />);
  if (!sale) fireEvent.change(screen.getByLabelText("Preferred move-in"), { target: { value: "2035-10-01" } });
  const input = screen.getByLabelText(sale ? "Message to seller" : "Message to owner");
  await userEvent.type(input, "I would like to view the apartment on Saturday.");
  const button = screen.getByRole("button", { name: sale ? "Send purchase inquiry" : "Send rental inquiry" });
  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("Please wait 60 seconds");
  expect(input).toHaveValue("I would like to view the apartment on Saturday.");
  expect(send).toHaveBeenCalledTimes(1);
  await userEvent.click(button);
  expect(vi.mocked(send).mock.calls[0]).toEqual(vi.mocked(send).mock.calls[1]);
});

it.each([true, false])("distinguishes temporary report throttle from open-report quota (temporary=%s)", async temporary => {
  vi.mocked(api.reportProperty).mockRejectedValue(new ApiError("limited", 429, temporary ? 90 : undefined));
  render(<PropertyReportForm propertyId={1} />);
  await userEvent.click(screen.getByRole("button", { name: "Report listing" }));
  await userEvent.type(screen.getByLabelText("Issue description"), "The price information is inaccurate.");
  await userEvent.click(screen.getByRole("button", { name: "Submit report" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(temporary ? "Please wait 90 seconds" : "20 open reports");
  expect(screen.getByLabelText("Issue description")).toHaveValue("The price information is inaccurate.");
});

it("keeps queued photos and the upload request ID after a rate limit", async () => {
  vi.mocked(api.ownerPhotos).mockResolvedValue([]);
  vi.mocked(api.uploadPropertyPhoto).mockRejectedValue(new ApiError("limited", 429, 120));
  render(<PropertyPhotoManager propertyId={1} title="Apartment" />);
  await userEvent.upload(await screen.findByLabelText("Add photos"), new File(["photo"], "apartment.png", { type: "image/png" }));
  const button = screen.getByRole("button", { name: "Upload photos (1)" });
  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("Please wait 120 seconds");
  expect(screen.getByRole("button", { name: "Remove from queue: apartment.png" })).toBeVisible();
  expect(api.uploadPropertyPhoto).toHaveBeenCalledTimes(1);
  await userEvent.click(button);
  expect(vi.mocked(api.uploadPropertyPhoto).mock.calls[0]).toEqual(vi.mocked(api.uploadPropertyPhoto).mock.calls[1]);
});
