import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import OccupancyImport, { type OccupancyImportResult } from "./OccupancyImport";

vi.mock("./api", () => ({ api: { importOccupancy: vi.fn(), fetchOccupancyUrl: vi.fn() }, ApiError: class extends Error {} }));
afterEach(() => { vi.resetAllMocks(); localStorage.clear(); });
const preview: OccupancyImportResult = { ranges: [{ check_in: "2026-11-01", check_out: "2026-11-04", status: "ready" }], ignored: 0, clipped: 0, applied: false, created: 0 };

it("fetches a URL only on demand and confirms the reviewed snapshot without refetching", async () => {
  vi.mocked(api.fetchOccupancyUrl).mockResolvedValue({ content: "sanitized snapshot" });
  vi.mocked(api.importOccupancy).mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, applied: true, created: 1 });
  render(<OccupancyImport propertyId={7} onImported={() => {}} />);
  fireEvent.change(screen.getByLabelText("Private iCal HTTPS link"), { target: { value: "https://calendar.example/a?token=secret" } });
  expect(api.fetchOccupancyUrl).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Fetch and preview link"));
  expect(await screen.findByText(/New block/)).toBeVisible();
  expect(screen.getByLabelText("Private iCal HTTPS link")).toHaveValue("");
  expect(api.importOccupancy).toHaveBeenLastCalledWith(7, "sanitized snapshot", false);
  fireEvent.click(screen.getByText("Confirm block import"));
  expect(await screen.findByText(/Import completed/)).toBeVisible();
  expect(api.importOccupancy).toHaveBeenLastCalledWith(7, "sanitized snapshot", true);
  expect(api.fetchOccupancyUrl).toHaveBeenCalledTimes(1);
});

it("retries download failures and invalidates a preview when its source changes", async () => {
  vi.mocked(api.fetchOccupancyUrl).mockRejectedValueOnce(new Error("network")).mockResolvedValue({ content: "snapshot" });
  vi.mocked(api.importOccupancy).mockResolvedValue(preview);
  render(<OccupancyImport propertyId={7} onImported={() => {}} />);
  fireEvent.change(screen.getByLabelText("Private iCal HTTPS link"), { target: { value: "https://calendar.example/a" } });
  fireEvent.click(screen.getByText("Fetch and preview link"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Calendar could not be fetched");
  expect(api.importOccupancy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Fetch and preview link"));
  expect(await screen.findByText("Confirm block import")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Private iCal HTTPS link"), { target: { value: "https://calendar.example/b" } });
  expect(screen.queryByText("Confirm block import")).toBeNull();
  expect(screen.getByText("Preview import")).toBeDisabled();
});

it("does not preview a downloaded snapshot after an account changes", async () => {
  localStorage.setItem("staysphere_token", "first");
  let resolve!: (value: { content: string }) => void;
  vi.mocked(api.fetchOccupancyUrl).mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<OccupancyImport propertyId={7} onImported={() => {}} />);
  fireEvent.change(screen.getByLabelText("Private iCal HTTPS link"), { target: { value: "https://calendar.example/a" } });
  fireEvent.click(screen.getByText("Fetch and preview link"));
  expect(screen.getByText("Fetch and preview link")).toBeDisabled();
  localStorage.setItem("staysphere_token", "second");
  await act(async () => { window.dispatchEvent(new Event("storage")); resolve({ content: "old account" }); });
  expect(api.importOccupancy).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Private iCal HTTPS link")).toHaveValue("");
});
async function choose(content = "calendar") {
  const bytes = new TextEncoder().encode(content);
  await act(async () => { fireEvent.change(screen.getByLabelText(/iCal file/), { target: { files: [{ size: bytes.length, arrayBuffer: async () => bytes.buffer }] } }); });
}

it("shows occupied ranges and their types for a conflict without allowing confirmation", async () => {
  vi.mocked(api.importOccupancy).mockResolvedValue({ ...preview, ranges: [{ ...preview.ranges[0], status: "conflict", conflicts: [
    { check_in: "2026-10-31", check_out: "2026-11-02", kind: "reservation" },
    { check_in: "2026-11-03", check_out: "2026-11-05", kind: "block" },
  ] }] });
  render(<OccupancyImport propertyId={7} onImported={() => {}} />);
  await choose();
  fireEvent.click(screen.getByText("Preview import"));
  expect(await screen.findByText(/Reservation or preparation time:/)).toHaveTextContent("Oct 31, 2026");
  expect(screen.getByText(/Existing block:/)).toHaveTextContent("Nov 5, 2026");
  expect(screen.getByText("Confirm block import")).toBeDisabled();
  await choose("new calendar");
  expect(screen.queryByText(/Reservation or preparation time:/)).toBeNull();
});

it("previews without writes, requires confirmation and refreshes blocks after success", async () => {
  const refresh = vi.fn();
  vi.mocked(api.importOccupancy).mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, applied: true, created: 1 });
  render(<OccupancyImport propertyId={7} onImported={refresh} />);
  await choose();
  expect(api.importOccupancy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Preview import"));
  expect(await screen.findByText(/New block/)).toBeVisible();
  expect(api.importOccupancy).toHaveBeenLastCalledWith(7, "calendar", false);
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Confirm block import"));
  expect(await screen.findByText(/Import completed/)).toBeVisible();
  expect(api.importOccupancy).toHaveBeenLastCalledWith(7, "calendar", true);
  expect(refresh).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Close preview"));
  expect(screen.queryByText(/Import completed/)).toBeNull();
  expect(screen.getByLabelText(/iCal file/)).toHaveFocus();
});

it("reports a conflict appearing at confirmation and requires a new preview", async () => {
  const refresh = vi.fn();
  vi.mocked(api.importOccupancy).mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, ranges: [{ ...preview.ranges[0], status: "conflict" }] });
  render(<OccupancyImport propertyId={7} onImported={refresh} />);
  await choose();
  fireEvent.click(screen.getByText("Preview import"));
  fireEvent.click(await screen.findByText("Confirm block import"));
  expect(await screen.findByRole("alert")).toHaveTextContent("No dates were imported");
  expect(screen.getByText("Confirm block import")).toBeDisabled();
  expect(refresh).not.toHaveBeenCalled();
  await choose("replacement");
  expect(screen.queryByText("Confirm block import")).toBeNull();
});

it("rejects oversized files and discards results from a replaced account", async () => {
  localStorage.setItem("staysphere_token", "first");
  const refresh = vi.fn();
  let resolve!: (value: OccupancyImportResult) => void;
  vi.mocked(api.importOccupancy).mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<OccupancyImport propertyId={7} onImported={refresh} />);
  fireEvent.change(screen.getByLabelText(/iCal file/), { target: { files: [{ size: 100_001 }] } });
  expect(screen.getByRole("alert")).toHaveTextContent("100 KB");
  await choose();
  fireEvent.click(screen.getByText("Preview import"));
  expect(screen.getByText("Preview import")).toBeDisabled();
  localStorage.setItem("staysphere_token", "second");
  await act(async () => { window.dispatchEvent(new Event("storage")); resolve({ ...preview, applied: true }); });
  expect(screen.queryByText(/Import completed/)).toBeNull();
  expect(refresh).not.toHaveBeenCalled();
});
