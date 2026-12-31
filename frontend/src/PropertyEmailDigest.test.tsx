import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import PropertyEmailDigest, { type EmailDigestStatus } from "./PropertyEmailDigest";

vi.mock("./api", () => ({ api: { emailDigestStatus: vi.fn(), setEmailDigest: vi.fn(), retryEmailDigest: vi.fn() } }));
afterEach(() => { vi.resetAllMocks(); localStorage.clear(); });
const status: EmailDigestStatus = { interval_hours: 1, next_run_at: null, enabled: false, verified: true, available: true, last_status: "unconfigured", last_attempt_at: null, last_accepted_at: null };

it("retries a failure with explicit renewed consent without resetting the baseline", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue({ ...status, last_status: "failed" });
  vi.mocked(api.retryEmailDigest).mockResolvedValue({ ...status, enabled: true, last_status: "pending" });
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  fireEvent.click(await screen.findByText("Retry and enable sending"));
  expect(await screen.findByText("Email digest is enabled.")).toBeVisible();
  expect(api.retryEmailDigest).toHaveBeenCalledTimes(1);
  expect(api.setEmailDigest).not.toHaveBeenCalled();
  expect(screen.queryByText("Retry and enable sending")).toBeNull();
});

it("blocks retry until status is refreshed after an uncertain request", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue({ ...status, last_status: "failed" });
  vi.mocked(api.retryEmailDigest).mockRejectedValue(new Error());
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  fireEvent.click(await screen.findByText("Retry and enable sending"));
  expect(await screen.findByText("Change was not confirmed. Refresh status before trying again.")).toBeVisible();
  expect(screen.getByText("Retry and enable sending")).toBeDisabled();
});

it("changes frequency without enabling email and shows the persisted schedule", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue(status);
  vi.mocked(api.setEmailDigest).mockResolvedValue({ ...status, interval_hours: 24 });
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  fireEvent.change(await screen.findByLabelText("Email digest frequency"), { target: { value: "24" } });
  await screen.findByText("Email digest is disabled.");
  expect(vi.mocked(api.setEmailDigest)).toHaveBeenCalledWith(false, 24);
  expect(await screen.findByDisplayValue("Once a day")).toBeVisible();
});

it("requires explicit verified opt-in and supports disabling", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue(status);
  vi.mocked(api.setEmailDigest).mockResolvedValueOnce({ ...status, enabled: true }).mockResolvedValue(status);
  render(<PropertyEmailDigest />);
  expect(api.emailDigestStatus).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  expect(await screen.findByText("Email digest is disabled.")).toBeVisible();
  expect(api.setEmailDigest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Enable email digest"));
  fireEvent.click(await screen.findByText("Disable email digest"));
  expect(await screen.findByText("Email digest is disabled.")).toBeVisible();
  expect(vi.mocked(api.setEmailDigest).mock.calls).toEqual([[true], [false]]);
});

it("blocks enabling without verified email and explains server availability", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue({ ...status, verified: false, available: false });
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  expect(await screen.findByText("Enable email digest")).toBeDisabled();
  expect(screen.getByText("verify your email address")).toHaveAttribute("href", "/verify-email");
  expect(screen.getByText("Email digest is not enabled on the server.")).toBeVisible();
});

it("requires a status refresh after uncertain writes", async () => {
  vi.mocked(api.emailDigestStatus).mockResolvedValue(status);
  vi.mocked(api.setEmailDigest).mockRejectedValue(new Error());
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  fireEvent.click(await screen.findByText("Enable email digest"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Change was not confirmed");
  expect(screen.getByText("Enable email digest")).toBeDisabled();
  fireEvent.click(screen.getByText("Refresh email digest status"));
  expect(await screen.findByText("Enable email digest")).toBeEnabled();
});

it("discards previous-account reads", async () => {
  localStorage.setItem("staysphere_token", "first");
  let resolve!: (value: EmailDigestStatus) => void;
  vi.mocked(api.emailDigestStatus).mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<PropertyEmailDigest />);
  fireEvent.click(screen.getByRole("button", { name: "Email notification digest" }));
  const signal = vi.mocked(api.emailDigestStatus).mock.calls[0][0];
  localStorage.setItem("staysphere_token", "second");
  await act(async () => { window.dispatchEvent(new Event("storage")); resolve(status); });
  expect(signal?.aborted).toBe(true);
  expect(screen.queryByText("Enable email digest")).toBeNull();
});
