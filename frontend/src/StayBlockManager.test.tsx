import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import StayBlockManager from "./StayBlockManager";
import { api, ApiError } from "./api";
import { propertyToday, shiftDate } from "./stay-types";

vi.mock("./api", () => ({ api: { stayBlocks: vi.fn(), createStayBlock: vi.fn(), removeStayBlock: vi.fn() }, ApiError: class extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status; } } }));
const property = { id: 7, venue_id: 1, title: "Nightly stay apartment", description: "An entire apartment for holidays and work.", city: "Riverton", offer_type: "short_stay" as const, area_sqm: 50, rooms: 2, price_cents: 6500, currency: "EUR" as const, contact_email: "owner@example.com", is_published: true, timezone: "Europe/Paris" };
const block = { id: 1, venue_id: 1, check_in: propertyToday(), check_out: shiftDate(propertyToday(), 2), reason: "Renovation", active: true, created_at: new Date().toISOString() };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.stayBlocks).mockResolvedValue({ items: [], total: 0, has_next: false });
  vi.mocked(api.createStayBlock).mockResolvedValue(block);
  vi.mocked(api.removeStayBlock).mockResolvedValue(undefined);
});

it("reuses request IDs after failure and submits a private block", async () => {
  vi.mocked(api.createStayBlock).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(block);
  const user = userEvent.setup(); render(<StayBlockManager property={property} />);
  await user.type(screen.getByLabelText("Private reason (optional)"), "Renovation");
  fireEvent.change(screen.getByLabelText("Block end"), { target: { value: block.check_out } });
  await user.click(screen.getByRole("button", { name: "Block dates" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Block was not saved");
  await user.click(screen.getByRole("button", { name: "Block dates" }));
  await screen.findByText("Dates blocked.");
  expect(vi.mocked(api.createStayBlock).mock.calls[0]).toEqual(vi.mocked(api.createStayBlock).mock.calls[1]);
  expect(api.createStayBlock).toHaveBeenCalledWith(7, expect.objectContaining({ check_in: block.check_in, check_out: block.check_out, reason: "Renovation" }));
});

it("requires confirmation before removing a block and refreshes the list", async () => {
  vi.mocked(api.stayBlocks).mockResolvedValueOnce({ items: [block], total: 1, has_next: false }).mockResolvedValue({ items: [], total: 0, has_next: false });
  const user = userEvent.setup(); render(<StayBlockManager property={property} />);
  await user.click(await screen.findByRole("button", { name: "Remove block" }));
  expect(api.removeStayBlock).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm removal" }));
  await waitFor(() => expect(api.removeStayBlock).toHaveBeenCalledWith(7, 1));
  await screen.findByText("Active blocks: 0");
});

it("reports reservation conflicts without clearing the owner's input", async () => {
  vi.mocked(api.createStayBlock).mockRejectedValue(new ApiError("Conflict", 409));
  const user = userEvent.setup(); render(<StayBlockManager property={property} />);
  await user.type(screen.getByLabelText("Private reason (optional)"), "Personal stay");
  await user.click(screen.getByRole("button", { name: "Block dates" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Dates overlap");
  expect(screen.getByLabelText("Private reason (optional)")).toHaveValue("Personal stay");
});
