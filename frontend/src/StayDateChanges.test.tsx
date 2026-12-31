import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";
import StayDateChanges from "./StayDateChanges";
import type { Stay, StayChange, StayQuote } from "./stay-types";
import { propertyToday, shiftDate } from "./stay-types";

vi.mock("./api", () => ({ api: { stayChanges: vi.fn(), stayChangeQuote: vi.fn(), requestStayChange: vi.fn(), decideStayChange: vi.fn() }, ApiError: class extends Error {} }));
const today = propertyToday();
const stay: Stay = { id: 1, property_id: 7, check_in: shiftDate(today, 5), check_out: shiftDate(today, 8), guests: 2, status: "confirmed", title: "Apartment", city: "Riverton", timezone: "Europe/Paris", contact_email: "host@example.com", nightly_rate_cents: 6500, total_cents: 19500, currency: "EUR", created_at: "2026-10-01T10:00:00Z", payment_method: "pay_on_arrival" };
const quote: StayQuote = { nights: 3, nightly_rate_cents: 7000, total_cents: 21000, currency: "EUR", timezone: stay.timezone, payment_method: "pay_on_arrival", check_in_time: "15:00", check_out_time: "10:00" };
const change: StayChange = { id: 8, stay_id: 1, check_in: shiftDate(today, 6), check_out: shiftDate(today, 9), original: stay, quote, status: "pending", created_at: stay.created_at, resolved_at: null };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.stayChanges).mockResolvedValue({ items: [], total: 0, has_next: false });
  vi.mocked(api.stayChangeQuote).mockResolvedValue(quote);
  vi.mocked(api.requestStayChange).mockResolvedValue(change);
});

it("loads history on demand, requires price consent and preserves request identity after failure", async () => {
  const user = userEvent.setup();
  render(<StayDateChanges stay={stay} owner={false} onChanged={vi.fn()} />);
  expect(api.stayChanges).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  await screen.findByText("No date change requests.");
  fireEvent.change(screen.getByLabelText("New check-in"), { target: { value: change.check_in } });
  fireEvent.change(screen.getByLabelText("New check-out"), { target: { value: change.check_out } });
  await user.click(screen.getByRole("button", { name: "Check new dates and price" }));
  const send = await screen.findByRole("button", { name: "Send change request" });
  expect(send).toBeDisabled();
  await user.click(screen.getByRole("checkbox"));
  vi.mocked(api.requestStayChange).mockRejectedValueOnce(new Error("network"));
  await user.click(send);
  await screen.findByRole("alert");
  await user.click(send);
  await screen.findByText(/Request sent/);
  expect(api.requestStayChange).toHaveBeenCalledTimes(2);
  const [first, second] = vi.mocked(api.requestStayChange).mock.calls;
  expect(first).toEqual(second);
  expect(first[1]).toMatchObject({ check_in: change.check_in, check_out: change.check_out, quote, guests: 2 });
});

it("invalidates quote and consent when dates change", async () => {
  const user = userEvent.setup(); render(<StayDateChanges stay={stay} owner={false} onChanged={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  await screen.findByText("No date change requests.");
  await user.click(screen.getByRole("button", { name: "Check new dates and price" }));
  await user.click(await screen.findByRole("checkbox"));
  fireEvent.change(screen.getByLabelText("New check-in"), { target: { value: change.check_in } });
  expect(screen.queryByRole("button", { name: "Send change request" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Check new dates and price" }));
  expect(await screen.findByRole("checkbox")).not.toBeChecked();
});

it("shows owner decisions, preserves the pending state on conflict and refreshes after success", async () => {
  vi.mocked(api.stayChanges).mockResolvedValue({ items: [change], total: 1, has_next: false });
  vi.mocked(api.decideStayChange).mockRejectedValueOnce(new Error("conflict")).mockResolvedValueOnce({ ...change, status: "accepted" });
  const onChanged = vi.fn(); const user = userEvent.setup();
  render(<StayDateChanges stay={stay} owner onChanged={onChanged} />);
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  const accept = await screen.findByRole("button", { name: "Approve dates and price" });
  expect(screen.queryByRole("button", { name: "Withdraw request" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("New check-in")).not.toBeInTheDocument();
  await user.click(accept);
  await screen.findByRole("alert"); expect(onChanged).not.toHaveBeenCalled();
  await user.click(accept);
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(api.decideStayChange).toHaveBeenLastCalledWith(1, 8, "accept");
});

it("offers guest withdrawal and aborts history when closed", async () => {
  vi.mocked(api.stayChanges).mockResolvedValue({ items: [change], total: 1, has_next: false });
  vi.mocked(api.decideStayChange).mockResolvedValue({ ...change, status: "withdrawn" });
  const user = userEvent.setup(); render(<StayDateChanges stay={stay} owner={false} onChanged={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  await user.click(await screen.findByRole("button", { name: "Withdraw request" }));
  expect(api.decideStayChange).toHaveBeenCalledWith(1, 8, "withdraw");
  const signal = vi.mocked(api.stayChanges).mock.calls.at(-1)![2]!;
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  expect(signal.aborted).toBe(true);
});

it("refreshes the booking when a retried submission has already been approved", async () => {
  vi.mocked(api.requestStayChange).mockResolvedValue({ ...change, status: "accepted" });
  const onChanged = vi.fn(); const user = userEvent.setup();
  render(<StayDateChanges stay={stay} owner={false} onChanged={onChanged} />);
  await user.click(screen.getByRole("button", { name: "Date changes" }));
  await screen.findByText("No date change requests.");
  await user.click(screen.getByRole("button", { name: "Check new dates and price" }));
  await user.click(await screen.findByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Send change request" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(screen.queryByText(/your current reservation remains valid/)).not.toBeInTheDocument();
});
