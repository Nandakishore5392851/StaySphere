import { ApiError } from "./api";

export function accountAccessError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return error.message;
    if (error.status === 401) return "Incorrect email address or password.";
    if (error.status === 409) return "An account with this email address already exists. Sign in or request a new password.";
    if (error.status === 403) return "Access is currently not permitted for this account or mode.";
    if (error.status === 422) return "Check your email address and password. Password must be at least 8 characters long.";
    if (error.status >= 500) return "Sign in is currently unavailable. Please try again later.";
  }
  return "Request failed. Check your connection and try again.";
}
