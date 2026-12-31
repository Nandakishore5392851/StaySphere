import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import OccupancyImport from "./OccupancyImport";
import OccupancyImportHistory, { type OccupancyImportRun } from "./OccupancyImportHistory";

vi.mock("./api", () => ({ api: { occupancyImportHistory: vi.fn(), importOccupancy: vi.fn() }, ApiError: class extends Error {} }));
afterEach(() => { vi.resetAllMocks(); localStorage.clear(); });
const row: OccupancyImportRun = { id: 1, created_at: "2026-10-28T09:30:00Z", status: "applied", created: 2, existing: 1, conflicts: 0, ignored: 3, clipped: 1 };

it("loads on demand, retries errors and distinguishes conflict and no-op outcomes", async () => {
  vi.mocked(api.occupancyImportHistory).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([
    { ...row, id: 3, status: "conflict", created: 0, conflicts: 1 }, { ...row, id: 2, created: 0 }, row,
  ]);
  render(<OccupancyImportHistory propertyId={7} revision={0} />);
  expect(api.occupancyImportHistory).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Calendar import history"));
  expect(await screen.findByRole("alert")).toHaveTextContent("History could not be loaded");
  fireEvent.click(screen.getByText("Refresh import history"));
  expect(await screen.findByText(/Import blocked/)).toBeVisible();
  expect(screen.getByText(/Import completed with no new/)).toBeVisible();
  expect(screen.getByText(/Import succeeded/)).toBeVisible();
  expect(screen.getAllByText(/UTC/)).toHaveLength(3);
  expect(screen.getByText(/New blocks: 2/)).toHaveTextContent("Ignored events: 3");
});

it("reloads after a confirmation and clears old data while loading", async () => {
  vi.mocked(api.occupancyImportHistory).mockResolvedValueOnce([]).mockResolvedValueOnce([row]);
  const view = render(<OccupancyImportHistory propertyId={7} revision={0} />);
  fireEvent.click(screen.getByText("Calendar import history"));
  expect(await screen.findByText(/No import attempts/)).toBeVisible();
  view.rerender(<OccupancyImportHistory propertyId={7} revision={1} />);
  expect(await screen.findByText(/Import succeeded/)).toBeVisible();
  expect(api.occupancyImportHistory).toHaveBeenCalledTimes(2);
});

it("discards an old account's pending history and closes it on a session change", async () => {
  localStorage.setItem("staysphere_token", "first");
  let resolve!: (value: OccupancyImportRun[]) => void;
  vi.mocked(api.occupancyImportHistory).mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<OccupancyImport propertyId={7} onImported={() => {}} />);
  fireEvent.click(screen.getByText("Calendar import history"));
  const signal = vi.mocked(api.occupancyImportHistory).mock.calls[0][1];
  localStorage.setItem("staysphere_token", "second");
  await act(async () => { window.dispatchEvent(new Event("storage")); resolve([row]); });
  expect(signal?.aborted).toBe(true);
  expect(screen.queryByText(/Import succeeded/)).toBeNull();
  expect(screen.getByText("Calendar import history")).toHaveAttribute("aria-expanded", "false");
});
