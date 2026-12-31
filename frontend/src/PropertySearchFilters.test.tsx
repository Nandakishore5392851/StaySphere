import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import PropertyHome from "./PropertyHome";
import { api } from "./api";
import { parseStayDates } from "./stay-types";

vi.mock("./api", () => ({ api: { properties: vi.fn() } }));
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear();
  vi.mocked(api.properties).mockResolvedValue({ items: [], total: 0, limit: 12, offset: 0, has_next: false });
});

it("requires complete stay dates and clears availability when switching offer types", async () => {
  const user = userEvent.setup(); render(<PropertyHome />);
  await user.click(screen.getByRole("button", { name: "Short stay" }));
  await user.click(screen.getByText("Advanced filters & sorting"));
  await user.type(screen.getByLabelText("Guests in search"), "3");
  const count = vi.mocked(api.properties).mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter check-in");
  expect(api.properties).toHaveBeenCalledTimes(count);
  await user.type(screen.getByLabelText("Check-in date"), "2030-10-04");
  await user.type(screen.getByLabelText("Check-out date"), "2030-10-07");
  await user.click(screen.getByRole("button", { name: "Apply filters" }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("", "short_stay", 0, expect.anything(), expect.objectContaining({ check_in: "2030-10-04", check_out: "2030-10-07", guests: 3 })));
  await user.click(screen.getByRole("button", { name: "Long-term rental" }));
  expect(vi.mocked(api.properties).mock.lastCall?.[4]?.check_in).toBeUndefined();
});

it.each([
  "check_in=2030-02-30&check_out=2030-03-05&guests=2",
  "check_in=2030-10-04&check_out=2030-10-04&guests=2",
  "check_in=2030-10-04&check_out=2031-10-07&guests=2",
  "check_in=2030-10-04&check_out=2030-10-07&guests=0",
  "check_in=2030-10-04&check_out=2030-10-07&guests=1.5",
  "check_in=2030-10-04&guests=2",
])("ignores invalid booking prefills: %s", query => {
  expect(parseStayDates(new URLSearchParams(query))).toBeUndefined();
});

it("applies price in cents and studio zero, then resets price on offer changes", async () => {
  const user = userEvent.setup(); render(<PropertyHome />);
  await user.click(screen.getByText("Advanced filters & sorting"));
  expect(screen.getByLabelText("Min price")).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Long-term rental" }));
  await user.click(screen.getByText("Advanced filters & sorting"));
  await user.type(screen.getByLabelText("Min price"), "500.25");
  await user.type(screen.getByLabelText("Max price"), "700");
  await user.type(screen.getByLabelText(/Rooms/), "0");
  await user.type(screen.getByLabelText("Min area (m²)"), "30");
  await user.selectOptions(screen.getByLabelText("Sort by"), "price_asc");
  await user.click(screen.getByRole("button", { name: "Apply filters" }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("", "long_term", 0, expect.anything(), { min_price_cents: 50025, max_price_cents: 70000, currency: "EUR", rooms: 0, min_area_sqm: 30, sort: "price_asc" }));
  await user.click(screen.getByRole("button", { name: "For sale" }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("", "sale", 0, expect.anything(), expect.objectContaining({ rooms: 0, min_area_sqm: 30, sort: "newest" })));
  expect(vi.mocked(api.properties).mock.lastCall?.[4]?.min_price_cents).toBeUndefined();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(api.properties).toHaveBeenLastCalledWith("", "", 0, expect.anything(), {}));
});

it("rejects reversed ranges before sending a request", async () => {
  const user = userEvent.setup(); render(<PropertyHome />);
  await user.click(screen.getByText("Advanced filters & sorting"));
  await user.type(screen.getByLabelText("Min area (m²)"), "60");
  await user.type(screen.getByLabelText("Max area (m²)"), "40");
  const count = vi.mocked(api.properties).mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Minimum value cannot be greater");
  expect(api.properties).toHaveBeenCalledTimes(count);
});
