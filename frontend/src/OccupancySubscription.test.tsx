import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import OccupancySubscription from "./OccupancySubscription";

vi.mock("./api", () => ({ api: { occupancyFeedStatus: vi.fn(), rotateOccupancyFeed: vi.fn(), revokeOccupancyFeed: vi.fn() }, occupancySubscriptionUrl: (path: string) => `https://example.test/api${path}` }));
afterEach(() => { vi.resetAllMocks(); localStorage.clear(); });

it("loads on demand, requires confirmation and removes the secret after revocation", async () => {
  vi.mocked(api.occupancyFeedStatus).mockResolvedValue({ active: false });
  vi.mocked(api.rotateOccupancyFeed).mockResolvedValue({ active: true, path: "/occupancy-feeds/secret.ics" });
  vi.mocked(api.revokeOccupancyFeed).mockResolvedValue({ active: false });
  render(<OccupancySubscription propertyId={7} />);
  expect(api.occupancyFeedStatus).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Configure iCal subscription"));
  fireEvent.click(await screen.findByText("Create subscription link"));
  expect(screen.getByText("Cancel")).toHaveFocus();
  expect(api.rotateOccupancyFeed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Cancel"));
  fireEvent.click(screen.getByText("Create subscription link"));
  fireEvent.click(screen.getByText("Confirm change"));
  expect(await screen.findByLabelText("Secret subscription link")).toHaveValue("https://example.test/api/occupancy-feeds/secret.ics");
  await waitFor(() => expect(screen.getByLabelText("Secret subscription link")).toHaveFocus());
  fireEvent.click(screen.getByText("Revoke subscription"));
  expect(api.revokeOccupancyFeed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Confirm change"));
  expect(await screen.findByText("Subscription is inactive.")).toBeVisible();
  expect(screen.queryByLabelText("Secret subscription link")).toBeNull();
  expect(api.revokeOccupancyFeed).toHaveBeenCalledWith(7);
});

it("allows retry after a status failure and discards a secret after a session change", async () => {
  localStorage.setItem("staysphere_token", "first");
  vi.mocked(api.occupancyFeedStatus).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ active: true });
  let resolve!: (value: { active: boolean; path: string }) => void;
  vi.mocked(api.rotateOccupancyFeed).mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<OccupancySubscription propertyId={7} />);
  fireEvent.click(screen.getByText("Configure iCal subscription"));
  expect(await screen.findByRole("alert")).toBeVisible();
  fireEvent.click(screen.getByText("Check subscription status"));
  fireEvent.click(await screen.findByText("Replace subscription link"));
  fireEvent.click(screen.getByText("Confirm change"));
  expect(screen.getByText("Confirm change")).toBeDisabled();
  localStorage.setItem("staysphere_token", "second");
  await act(async () => { resolve({ active: true, path: "/occupancy-feeds/old-account.ics" }); });
  expect(screen.queryByLabelText("Secret subscription link")).toBeNull();
});
