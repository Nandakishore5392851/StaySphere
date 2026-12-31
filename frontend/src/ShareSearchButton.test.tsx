import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import ShareSearchButton from "./ShareSearchButton";

afterEach(() => vi.restoreAllMocks());

it("copies the supplied search URL and exposes a selectable fallback if clipboard access fails", async () => {
  const user = userEvent.setup();
  const path = "/?city=Northport&rooms=0&offset=12";
  render(<ShareSearchButton path={path} />);
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  await user.click(screen.getByRole("button", { name: "Copy search link" }));
  expect(copy).toHaveBeenCalledWith(`${window.location.origin}${path}`);
  expect(screen.getByRole("status")).toHaveTextContent("Search link copied.");
  copy.mockRejectedValue(new Error("denied"));
  await user.click(screen.getByRole("button", { name: "Copy search link" }));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Copy search link manually")).toHaveValue(`${window.location.origin}${path}`);
  const input = screen.getByLabelText("Copy search link manually") as HTMLInputElement;
  expect(input).toHaveFocus();
  expect(input).toHaveAccessibleDescription(/The link is selected for manual copying/);
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(input.value.length);
  await user.click(screen.getByRole("button", { name: "Copy search link" }));
  expect(screen.getByLabelText("Copy search link manually")).toHaveFocus();
  copy.mockResolvedValue(undefined);
  await user.click(screen.getByRole("button", { name: "Copy search link" }));
  expect(screen.getByRole("status")).toHaveTextContent("Search link copied.");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Copy search link manually")).not.toBeInTheDocument();
});

it("clears feedback when filters change and ignores an older pending copy", async () => {
  const user = userEvent.setup();
  const view = render(<ShareSearchButton path="/?city=Riverton" />);
  let resolve!: () => void;
  const pending = new Promise<void>(done => { resolve = done; });
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockReturnValueOnce(pending).mockResolvedValue(undefined);
  await user.click(screen.getByRole("button"));
  expect(screen.getByRole("button", { name: "Copying…" })).toBeDisabled();
  await user.click(screen.getByRole("button"));
  expect(copy).toHaveBeenCalledTimes(1);
  view.rerender(<ShareSearchButton path="/?city=Nis" />);
  expect(screen.getByRole("button", { name: "Copy search link" })).toBeEnabled();
  await act(async () => { resolve(); await pending; });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button"));
  expect(copy).toHaveBeenLastCalledWith(`${window.location.origin}/?city=Nis`);
  expect(screen.getByRole("status")).toBeVisible();
  view.rerender(<ShareSearchButton path="/?city=Nis&rooms=2" />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("discards the previous manual fallback when the search changes", async () => {
  const user = userEvent.setup();
  const view = render(<ShareSearchButton path="/?city=Riverton" />);
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
  await user.click(screen.getByRole("button"));
  expect(screen.getByRole("alert")).toBeVisible();
  view.rerender(<ShareSearchButton path="/?city=Nis" />);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button"));
  expect(screen.getByRole("textbox")).toHaveValue(`${window.location.origin}/?city=Nis`);
});
