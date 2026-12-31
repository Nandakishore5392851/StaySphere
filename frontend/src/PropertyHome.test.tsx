import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import PropertyHome from "./PropertyHome";
import { api } from "./api";

vi.mock("./api", () => ({ api: { properties: vi.fn() } }));
const listing = { id: 7, title: "Riverside apartment", city: "Northport", offer_type: "sale" as const, area_sqm: 60, rooms: 2, price_cents: 14000000, currency: "EUR" as const, venue_id: 1, description: "Bright apartment with a balcony near the river.", contact_email: "owner@example.com", is_published: true };
beforeEach(() => { vi.resetAllMocks(); vi.mocked(api.properties).mockResolvedValue({ items: [listing], total: 1, limit: 12, offset: 0, has_next: false }); Element.prototype.scrollIntoView = vi.fn(); });

it("loads real listings, filters by city and offer, and exposes the owner's contact", async () => {
  const user = userEvent.setup(); render(<PropertyHome />);
  expect(await screen.findByRole("heading", { name: listing.title })).toBeVisible();
  expect(screen.queryByText("Morning above the pines")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "For sale" }));
  await user.type(screen.getByPlaceholderText("City or destination"), "Northport");
  await user.click(screen.getByRole("button", { name: /Search listings/ }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("Northport", "sale", 0, expect.any(AbortSignal), expect.objectContaining({ sort: "newest" })));
  await user.click(await screen.findByRole("button", { name: `Details: ${listing.title}` }));
  expect(screen.getByText(listing.description)).toBeVisible();
  expect(screen.getByRole("link", { name: /Contact owner/ })).toHaveAttribute("href", expect.stringContaining("mailto:owner%40example.com"));
});

it("distinguishes unavailable API from empty results and can retry", async () => {
  vi.mocked(api.properties).mockRejectedValueOnce(new Error("offline"));
  const user = userEvent.setup(); render(<PropertyHome />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Listings are currently unavailable");
  expect(screen.queryByText("No listings match this selection.")).not.toBeInTheDocument();
  vi.mocked(api.properties).mockResolvedValue({ items: [], total: 0, limit: 12, offset: 0, has_next: false });
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No listings match this selection.")).toBeVisible();
});

it("does not let an older search response overwrite the latest results", async () => {
  let resolveOld!: (value: Awaited<ReturnType<typeof api.properties>>) => void;
  vi.mocked(api.properties).mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  const user = userEvent.setup(); render(<PropertyHome />);
  const oldSignal = vi.mocked(api.properties).mock.calls[0][3];
  await user.click(screen.getByRole("button", { name: "For sale" }));
  expect(await screen.findByRole("heading", { name: listing.title })).toBeVisible();
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => resolveOld({ items: [{ ...listing, title: "Stale result" }], total: 1, limit: 12, offset: 0, has_next: false }));
  expect(screen.queryByRole("heading", { name: "Stale result" })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: listing.title })).toBeVisible();
});

it("restores filters from a URL but does not share unsubmitted location edits", async () => {
  window.history.replaceState(null, "", "/?city=Northport&offer_type=sale&rooms=0&offset=12");
  const user = userEvent.setup(); render(<PropertyHome />);
  await screen.findByRole("heading", { name: listing.title });
  expect(api.properties).toHaveBeenLastCalledWith("Northport", "sale", 12, expect.any(AbortSignal), { rooms: 0 });
  const input = screen.getByPlaceholderText("City or destination");
  await user.clear(input); await user.type(input, "Riverton");
  expect(new URLSearchParams(window.location.search).get("city")).toBe("Northport");
  expect(api.properties).toHaveBeenCalledTimes(1);
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  await user.click(screen.getByRole("button", { name: "Copy search link" }));
  expect(copy).toHaveBeenCalledWith(`${window.location.origin}/?city=Northport&offer_type=sale&rooms=0&offset=12`);
  await user.click(screen.getByRole("button", { name: /Search listings/ }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("Riverton", "sale", 0, expect.any(AbortSignal), { rooms: 0 }));
});
