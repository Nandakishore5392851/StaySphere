import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "./api";

function sessionSnapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribeSession(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("focus", callback);
  };
}
export default function EmailVerification({ token }: { token: string }) {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot);
  // A confirmation link identifies its own account; only resend uses the session.
  return <VerificationContent key={token ? `link:${token}` : `session:${session}`} token={token} session={session} />;
}
function VerificationContent({ token, session }: { token: string; session: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [sent, setSent] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    const update = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) window.clearInterval(timer);
    };
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  function waitBeforeResend(seconds: number) {
    setRemaining(seconds);
    setRetryAt(Date.now() + seconds * 1000);
  }
  const [error, setError] = useState("");
  const [statusVersion, setStatusVersion] = useState(0);
  const [account, setAccount] = useState<"loading" | "guest" | "unverified" | "verified" | "error">("loading");
  useEffect(() => {
    if (token) return;
    let active = true;
    api.me().then(user => { if (active && sessionSnapshot() === session) setAccount(user.email_verified ? "verified" : "unverified"); })
      .catch(error => { if (active && sessionSnapshot() === session) setAccount(error instanceof ApiError && error.status === 401 ? "guest" : "error"); });
    return () => { active = false; };
  }, [token, statusVersion, session]);
  function refreshStatus() {
    if (busy || account === "loading") return;
    setAccount("loading"); setError(""); setSent(false);
    setStatusVersion(value => value + 1);
  }

  async function submit(confirm: boolean) {
    if (!confirm && sessionSnapshot() !== session) return;
    if (busy || (!confirm && remaining > 0)) return;
    setBusy(true); setError(""); setSent(false);
    try {
      if (confirm) { await api.confirmEmailVerification(token); setDone(true); }
      else { await api.requestEmailVerification(); if (sessionSnapshot() !== session) return; setSent(true); waitBeforeResend(60); }
    } catch (error) {
      if (!confirm && sessionSnapshot() !== session) return;
      if (error instanceof ApiError && error.status === 429) {
        setError(error.message);
        if (!confirm) waitBeforeResend(error.retryAfter ?? 60);
      }
      else if (error instanceof ApiError && [400, 409, 410, 422].includes(error.status)) setError("The link is invalid, expired, or has already been used. Request a new link.");
      else if (error instanceof ApiError && error.status === 503) setError("Sending is currently unavailable. Please try again later. In demo mode, verification is not required.");
      else if (error instanceof ApiError && error.status === 403) setError("Verification is not available in demo mode and is not required for demo bookings.");
      else if (error instanceof ApiError && error.status === 401) setError("Sign in to request a new link.");
      else setError("Request failed. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <main id="main-content" tabIndex={-1} className="recovery-page">
    <Link to="/">StaySphere</Link>
    <h1>Email verification</h1>
    {done || account === "verified" ? <p role="status">Email address verified. You can continue making bookings and inquiries.</p> : <>
      <p>Verify your email address for new short-stay bookings and rental or purchase inquiries.</p>
      {token ? <button disabled={busy} onClick={() => void submit(true)}>{busy ? "Verifying…" : "Verify email"}</button> : account === "loading" ? <p role="status">Loading…</p> : account === "unverified" ? <button disabled={busy || remaining > 0} onClick={() => void submit(false)}>{busy ? "Sending…" : "Send new link"}</button> : account === "guest" ? <p>Sign in to request a new link for your account.</p> : <p role="alert">Unable to load account. Check your connection and try again.</p>}
      {sent && <p role="status">If verification is required, a link will be sent to your account email address. Please check your spam folder as well.</p>}
      {!token && account === "unverified" && retryAt > 0 && <>
        {remaining > 0 && <p>Resend available in {remaining} s.</p>}
        {remaining === 0 ? <p role="status">You can request a new link now.</p> : <p>Please wait before resending. No need to refresh the page.</p>}
      </>}
      {token && <a href="/verify-email">Request a new link</a>}
    </>}
    {!token && <button aria-disabled={busy || account === "loading"} onClick={refreshStatus}>Check verification status</button>}
    {error && <p role="alert">{error}</p>}
    <a href="/account">Back to account</a>
  </main>;
}
