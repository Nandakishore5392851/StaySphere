import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";
import AccountSecurity from "./AccountSecurity";

vi.mock("./api", async importOriginal => {
  const actual = await importOriginal<typeof import("./api")>();
  return { ...actual, api: { me: vi.fn(), logoutAllSessions: vi.fn() } };
});
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear();
  localStorage.setItem("staysphere_token", "session");
  vi.mocked(api.me).mockResolvedValue({ id: 1, email: "guest@example.com", role: "customer", email_verified: false });
});

async function confirm() {
  await userEvent.click(await screen.findByRole("button", { name: "Sign out all devices" }));
  await userEvent.click(screen.getByRole("button", { name: "Confirm sign out everywhere" }));
}

it("requires confirmation, allows cancel, and clears local credentials after success", async () => {
  vi.mocked(api.logoutAllSessions).mockResolvedValue(undefined);
  render(<AccountSecurity />);
  await userEvent.click(await screen.findByRole("button", { name: "Sign out all devices" }));
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(api.logoutAllSessions).not.toHaveBeenCalled();
  expect(localStorage.getItem("staysphere_token")).toBe("session");
  await confirm();
  expect(await screen.findByRole("status")).toHaveTextContent("All sessions and API keys have been revoked");
  expect(localStorage.getItem("staysphere_token")).toBeNull();
});

it("preserves the local session after failure and permits retry", async () => {
  vi.mocked(api.logoutAllSessions).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  render(<AccountSecurity />); await confirm();
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be confirmed");
  expect(localStorage.getItem("staysphere_token")).toBe("session");
  await userEvent.click(screen.getByRole("button", { name: "Confirm sign out everywhere" }));
  expect(await screen.findByRole("status")).toHaveTextContent("All sessions");
  expect(api.logoutAllSessions).toHaveBeenCalledTimes(2);
});

it("does not claim global revocation when authentication has expired", async () => {
  vi.mocked(api.logoutAllSessions).mockRejectedValue(new ApiError("expired", 401));
  render(<AccountSecurity />); await confirm();
  expect(await screen.findByRole("alert")).toHaveTextContent("signing out of all devices could not be confirmed");
  expect(localStorage.getItem("staysphere_token")).toBeNull();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("requires login before offering revocation", async () => {
  vi.mocked(api.me).mockRejectedValue(new ApiError("guest", 401));
  render(<AccountSecurity />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign in");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("handles an expired session on retry without offering revocation or claiming logout", async () => {
  vi.mocked(api.me).mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new ApiError("expired", 401));
  render(<AccountSecurity />);
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign in");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Account security" })).toHaveFocus();
  expect(api.logoutAllSessions).not.toHaveBeenCalled();
});

it("disables confirmation while pending and retains credentials until completion", async () => {
  let complete!: () => void;
  vi.mocked(api.logoutAllSessions).mockReturnValue(new Promise<void>(resolve => { complete = resolve; }));
  render(<AccountSecurity />); await confirm();
  expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(localStorage.getItem("staysphere_token")).toBe("session");
  expect(api.logoutAllSessions).toHaveBeenCalledTimes(1);
  await act(async () => complete());
  expect(localStorage.getItem("staysphere_token")).toBeNull();
});
