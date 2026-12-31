import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import PropertyHome from "./PropertyHome";
import { api } from "./api";

vi.mock("./api", () => ({
  api: {
    properties: vi.fn(),
    aiParsePropertySearch: vi.fn(),
  },
}));

const listing = {
  id: 7,
  title: "Central Apartment",
  city: "Riverton",
  offer_type: "long_term" as const,
  area_sqm: 55,
  rooms: 2,
  price_cents: 65000,
  currency: "EUR" as const,
  venue_id: 1,
  description: "Bright two-room apartment with parking.",
  contact_email: "owner@example.com",
  is_published: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.properties).mockResolvedValue({
    items: [listing],
    total: 1,
    limit: 12,
    offset: 0,
    has_next: false,
  });
  Element.prototype.scrollIntoView = vi.fn();
});

it("parses natural-language Smart Search into property filters", async () => {
  vi.mocked(api.aiParsePropertySearch).mockResolvedValue({
    filters: {
      city: "Riverton",
      offer_type: "long_term",
      currency: "EUR",
      max_price_cents: 70000,
      rooms: 2,
      has_parking: true,
      sort: "newest",
    },
    applied_summary: "Long-term rentals in Riverton up to 700 EUR with parking.",
  });

  const user = userEvent.setup();
  render(<PropertyHome />);
  await screen.findByRole("heading", { name: listing.title });

  await user.type(
    screen.getByLabelText("SMART SEARCH (AI)"),
    "2 room apartment in Riverton under 700 EUR with parking",
  );
  await user.click(screen.getByRole("button", { name: "Smart Search" }));

  await waitFor(() =>
    expect(api.aiParsePropertySearch).toHaveBeenCalledWith(
      "2 room apartment in Riverton under 700 EUR with parking",
    ),
  );
  await waitFor(() =>
    expect(api.properties).toHaveBeenLastCalledWith(
      "Riverton",
      "long_term",
      0,
      expect.any(AbortSignal),
      expect.objectContaining({
        currency: "EUR",
        max_price_cents: 70000,
        rooms: 2,
        has_parking: true,
      }),
    ),
  );
  expect(
    await screen.findByText("Long-term rentals in Riverton up to 700 EUR with parking."),
  ).toBeVisible();
});

it("shows an alert when Smart Search fails", async () => {
  vi.mocked(api.aiParsePropertySearch).mockRejectedValue(
    new Error("AI assistant is not configured"),
  );
  const user = userEvent.setup();
  render(<PropertyHome />);
  await screen.findByRole("heading", { name: listing.title });

  await user.type(screen.getByLabelText("SMART SEARCH (AI)"), "Riverton flat");
  await user.click(screen.getByRole("button", { name: "Smart Search" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "AI assistant is not configured",
  );
});
