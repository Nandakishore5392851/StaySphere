import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";
import PropertyReportForm from "./PropertyReportForm";
import PropertyModerationPage from "./PropertyModerationPage";
import type { ModerationCase, PropertyReport } from "./moderation-types";

vi.mock("./api", () => ({ api: { me: vi.fn(), reportProperty: vi.fn(), propertyReports: vi.fn(), moderationCases: vi.fn(), moderateProperty: vi.fn(), moderationHistory: vi.fn() }, ApiError: class extends Error { constructor(message: string, public status: number) { super(message); } } }));
const listing: ModerationCase = { id: 7, title: "Riverside apartment", state: "clear", version: 0, note: "", appeal: "", is_published: true };
const report: PropertyReport = { id: 1, property_id: 7, category: "misleading", details: "Address and photos are inaccurate.", status: "pending", listing, created_at: "2026-10-03T08:00:00Z", resolved_at: null, snapshot: { title: listing.title, city: "Riverton", description: "Original listing description.", offer_type: "sale", price_cents: 10000000, currency: "EUR" } };
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear(); localStorage.setItem("staysphere_token", "member");
  vi.mocked(api.me).mockResolvedValue({ id: 4, email: "admin@example.com", role: "admin" });
  vi.mocked(api.propertyReports).mockResolvedValue({ items: [report], total: 1, has_next: false });
  vi.mocked(api.moderationCases).mockResolvedValue({ items: [], total: 0, has_next: false });
});

it("keeps the report request ID across an uncertain response and confirms submission", async () => {
  vi.mocked(api.reportProperty).mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(report);
  const user = userEvent.setup(); render(<PropertyReportForm propertyId={7} />);
  await user.click(screen.getByRole("button", { name: "Report listing" }));
  await user.type(screen.getByLabelText("Issue description"), report.details);
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  await screen.findByRole("status");
  const calls = vi.mocked(api.reportProperty).mock.calls;
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0][1]).toMatchObject({ category: "misleading", details: report.details });
});

it("explains whitespace-only reports and focuses the description before retry", async () => {
  vi.mocked(api.reportProperty).mockResolvedValue(report);
  const user = userEvent.setup(); render(<PropertyReportForm propertyId={7} />);
  await user.click(screen.getByRole("button", { name: "Report listing" }));
  const description = screen.getByLabelText("Issue description");
  await user.type(description, "          ");
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  expect(api.reportProperty).not.toHaveBeenCalled();
  expect(description).toHaveFocus();
  expect(description).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("alert")).toHaveTextContent("at least 10 characters");
  await user.clear(description);
  await user.type(description, report.details);
  expect(description).toHaveAttribute("aria-invalid", "false");
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Your report has been sent");
});

it("requires an admin reason and blocks further decisions after a stale version", async () => {
  vi.mocked(api.moderateProperty).mockRejectedValue(new ApiError("stale", 409));
  const user = userEvent.setup(); render(<PropertyModerationPage />);
  await screen.findByRole("heading", { name: /Report #1/ });
  await user.selectOptions(screen.getByLabelText("Action"), "hide");
  expect(screen.getByRole("button", { name: "Suspend listing" })).toBeDisabled();
  await user.type(screen.getByLabelText("Reason for owner and administration"), "Please fix the description details.");
  await user.click(screen.getByRole("button", { name: "Suspend listing" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("button", { name: "Suspend listing" })).toBeDisabled();
  expect(api.moderateProperty).toHaveBeenCalledWith(7, expect.objectContaining({ action: "hide", version: 0 }), 1);
});

it("shows only the reporter's history to customers without owner or admin controls", async () => {
  vi.mocked(api.me).mockResolvedValue({ id: 2, email: "guest@example.com", role: "customer" });
  render(<PropertyModerationPage />);
  await screen.findByRole("heading", { name: /Report #1/ });
  expect(api.propertyReports).toHaveBeenCalledWith(false, "pending", 0, expect.any(AbortSignal));
  expect(screen.queryByLabelText("Action")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Decisions on my listings" })).not.toBeInTheDocument();
});

it("allows the owner to appeal, without offering restoration or report details", async () => {
  vi.mocked(api.me).mockResolvedValue({ id: 1, email: "owner@example.com", role: "owner" });
  vi.mocked(api.propertyReports).mockResolvedValue({ items: [], total: 0, has_next: false });
  const suspended: ModerationCase = { ...listing, state: "suspended", version: 1, is_published: false, note: "Fix the description before publishing." };
  vi.mocked(api.moderationCases).mockResolvedValue({ items: [suspended], total: 1, has_next: false });
  vi.mocked(api.moderateProperty).mockResolvedValue({ ...suspended, state: "appealed", version: 2 });
  const user = userEvent.setup(); render(<PropertyModerationPage />);
  await user.click(await screen.findByRole("button", { name: "Decisions on my listings" }));
  await screen.findByText(/Administrator note/);
  expect(screen.queryByRole("option", { name: "Lift publishing ban" })).not.toBeInTheDocument();
  expect(screen.queryByText(report.details)).not.toBeInTheDocument();
  await user.type(screen.getByLabelText("Reason for owner and administration"), "I have updated all details.");
  await user.click(screen.getByRole("button", { name: "Request another review" }));
  await waitFor(() => expect(api.moderateProperty).toHaveBeenCalledWith(7, expect.objectContaining({ action: "appeal", version: 1 }), undefined));
});

it("clears private content when the active account token disappears", async () => {
  render(<PropertyModerationPage />);
  await screen.findByRole("heading", { name: /Report #1/ });
  localStorage.removeItem("staysphere_token");
  window.dispatchEvent(new Event("storage"));
  await screen.findByRole("link", { name: "Sign in" });
  expect(screen.queryByText(report.details)).not.toBeInTheDocument();
});
