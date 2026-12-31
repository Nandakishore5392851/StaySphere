import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

export default function AccountSecurity() {
  const [session, setSession] = useState(() => localStorage.getItem("staysphere_token"));
  useEffect(() => {
    const refresh = () => setSession(localStorage.getItem("staysphere_token"));
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return <SecurityContent key={session ?? "anonymous"} session={session} refreshSession={() => setSession(localStorage.getItem("staysphere_token"))} />;
}

function SecurityContent({ session, refreshSession }: { session: string | null; refreshSession: () => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const revokeButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"heading" | "revoke" | null>(null);
  useEffect(() => {
    if (confirm) cancelButton.current?.focus();
    else if (focusTarget.current === "revoke") { revokeButton.current?.focus(); focusTarget.current = null; }
    if (!loading && focusTarget.current === "heading") { heading.current?.focus(); focusTarget.current = null; }
  }, [confirm, loading, done, email]);
  useEffect(() => {
    let active = true;
    api.me().then(user => { if (active) setEmail(user.email); })
      .catch(error => { if (active) {
        const guest = error instanceof ApiError && error.status === 401;
        setLoadFailed(!guest);
        setError(guest ? "Sign in to manage your account security." : "Unable to load account. Please try again.");
      } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);
  function retryLoad() {
    focusTarget.current = "heading";
    setLoading(true); setError(""); setLoadFailed(false); setAttempt(value => value + 1);
  }

  async function revoke() {
    if (localStorage.getItem("staysphere_token") !== session) { refreshSession(); return; }
    setBusy(true); setError("");
    try {
      await api.logoutAllSessions();
      if (localStorage.getItem("staysphere_token") !== session) { refreshSession(); return; }
      localStorage.removeItem("staysphere_token");
      focusTarget.current = "heading";
      setConfirm(false); setDone(true); setEmail("");
    } catch (error) {
      if (localStorage.getItem("staysphere_token") !== session) { refreshSession(); return; }
      if (error instanceof ApiError && error.status === 401) {
        localStorage.removeItem("staysphere_token");
        focusTarget.current = "heading";
        setEmail(""); setConfirm(false);
        setError("This session is no longer valid. Please sign in again; signing out of all devices could not be confirmed.");
      } else setError("Sign out of all devices could not be confirmed. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <main id="main-content" tabIndex={-1} className="recovery-page">
    <a href="/">StaySphere</a>
    <h1 ref={heading} tabIndex={-1}>Account security</h1>
    {loading ? <p role="status">Loading…</p> : done ? <p role="status">All sessions and API keys have been revoked, including this session. Please sign in again.</p> : email && <>
      <p>{email}</p>
      <h2>Sign out from all devices</h2>
      <p>All devices, including this one, will need to sign in again. All existing API keys will stop working; integrations will need new keys. Your password and reservations remain saved.</p>
      {confirm ? <fieldset disabled={busy}>
        <legend>Confirm signing out of all devices and revoking API keys</legend>
        <button onClick={() => void revoke()}>{busy ? "Signing out…" : "Confirm sign out everywhere"}</button>
        <button ref={cancelButton} onClick={() => { focusTarget.current = "revoke"; setConfirm(false); setError(""); }}>Cancel</button>
      </fieldset> : <button ref={revokeButton} onClick={() => setConfirm(true)}>Sign out all devices</button>}
    </>}
    {error && <p role="alert">{error}</p>}
    {loadFailed && <button onClick={retryLoad}>Try again</button>}
    <a href="/account">{done || !email ? "Sign in" : "Back to account"}</a>
  </main>;
}
