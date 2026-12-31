import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PropertyDetailPage from "./PropertyDetailPage";
import { api, ApiError } from "./api";

vi.mock("./api", () => ({ api: { property: vi.fn(), savedPropertyIds: vi.fn(), saveProperty: vi.fn() }, ApiError: class extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status; } } }));
const listing = { id: 7, venue_id: 1, title: "Riverside apartment", city: "Northport", description: "Bright apartment with a balcony near the river.", offer_type: "sale" as const, area_sqm: 60, rooms: 0, price_cents: 14000000, currency: "EUR" as const, contact_email: "owner@example.com", is_published: true };
beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); vi.mocked(api.property).mockResolvedValue(listing); });
afterEach(() => { vi.unstubAllGlobals(); });

it("shares only the public listing URL and details with the system share sheet", async () => {
  let complete!: () => void;
  const share = vi.fn(() => new Promise<void>(resolve => { complete = resolve; }));
  vi.stubGlobal("navigator", { share });
  render(<PropertyDetailPage id="7" />);
  const button = await screen.findByRole("button", { name: "Share listing" });
  fireEvent.click(button);
  expect(share).toHaveBeenCalledWith({ title: listing.title, text: "For sale · Northport", url: `${window.location.origin}/properties/7` });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(share).toHaveBeenCalledTimes(1);
  complete();
  await waitFor(() => expect(button).toBeEnabled());
  expect(screen.queryByText("Link copied.")).not.toBeInTheDocument();
});

it("treats closing the share sheet as cancellation and lets the visitor try again", async () => {
  const share = vi.fn().mockRejectedValueOnce(new DOMException("Cancelled", "AbortError")).mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share });
  render(<PropertyDetailPage id="7" />);
  const button = await screen.findByRole("button", { name: "Share listing" });
  fireEvent.click(button);
  await waitFor(() => expect(button).toBeEnabled());
  expect(screen.queryByLabelText("Copy address manually")).not.toBeInTheDocument();
  fireEvent.click(button);
  await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
});

it("offers manual copying when system sharing fails", async () => {
  vi.stubGlobal("navigator", { share: vi.fn().mockRejectedValue(new Error("Not allowed")) });
  render(<PropertyDetailPage id="7" />);
  fireEvent.click(await screen.findByRole("button", { name: "Share listing" }));
  expect(await screen.findByLabelText("Copy address manually")).toHaveValue(`${window.location.origin}/properties/7`);
  expect(screen.getByRole("button", { name: "Copy listing link" })).toBeEnabled();
});

it("keeps copy-link available when native sharing is unsupported", async () => {
  vi.stubGlobal("navigator", { share: undefined });
  render(<PropertyDetailPage id="7" />);
  await screen.findByRole("heading", { name: listing.title });
  expect(screen.queryByRole("button", { name: "Share listing" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy listing link" })).toBeEnabled();
});

it("loads a public listing without login and offers a shareable URL", async () => {
  const user = userEvent.setup(); render(<PropertyDetailPage id="7" />);
  expect(await screen.findByRole("heading", { name: listing.title })).toBeVisible();
  // The heading can render before the passive effect updates the browser title.
  await waitFor(() => expect(document.title).toBe(`${listing.title} | StaySphere`));
  expect(screen.getByText(/Studio/)).toBeVisible();
  expect(screen.getByText(listing.description)).toBeVisible();
  expect(screen.getByRole("link", { name: /Contact owner/ })).toHaveAttribute("href", expect.stringContaining("mailto:owner%40example.com"));
  expect(api.savedPropertyIds).not.toHaveBeenCalled();
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  await user.click(screen.getByRole("button", { name: "Copy listing link" }));
  expect(copy).toHaveBeenCalledWith(`${window.location.origin}/properties/7`);
  expect(screen.getByRole("status")).toHaveTextContent("Link copied.");
  copy.mockRejectedValue(new Error("denied"));
  await user.click(screen.getByRole("button", { name: "Copy listing link" }));
  expect(screen.getByLabelText("Copy address manually")).toHaveValue(`${window.location.origin}/properties/7`);
});

it.each(["0", "nope", "7/extra", "9007199254740992"])("rejects invalid ID %s without requesting data", id => {
  render(<PropertyDetailPage id={id} />);
  expect(screen.getByRole("heading", { name: "Listing unavailable." })).toBeVisible();
  expect(api.property).not.toHaveBeenCalled();
});

it("distinguishes withdrawn or missing listings from retryable errors", async () => {
  const user = userEvent.setup();
  vi.mocked(api.property).mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new ApiError("Not found", 404));
  render(<PropertyDetailPage id="7" />);
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Listing unavailable." })).toBeVisible();
  expect(screen.queryByText(listing.description)).not.toBeInTheDocument();
});

it("keeps listing visible after saved-status failure and retries", async () => {
  localStorage.setItem("staysphere_token", "test");
  vi.mocked(api.savedPropertyIds).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ property_ids: [7] });
  const user = userEvent.setup(); render(<PropertyDetailPage id="7" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Saved status could not be loaded");
  expect(screen.getByRole("heading", { name: listing.title })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /Remove from saved/ })).toBeEnabled());
});

it("aborts an in-flight request when leaving the page", () => {
  vi.mocked(api.property).mockReturnValue(new Promise(() => {}));
  const view = render(<PropertyDetailPage id="7" />);
  const signal = vi.mocked(api.property).mock.calls[0][1];
  view.unmount();
  expect(signal?.aborted).toBe(true);
});
