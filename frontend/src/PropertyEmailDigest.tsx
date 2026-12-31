import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "./api";

export type EmailDigestStatus = { interval_hours: 1 | 24; next_run_at: string | null; enabled: boolean; available: boolean; verified: boolean; last_status: "unconfigured" | "pending" | "accepted" | "failed" | "unverified"; last_attempt_at: string | null; last_accepted_at: string | null };
const snapshot = () => localStorage.getItem("staysphere_token") ?? "";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}
export default function PropertyEmailDigest() {
  const token = useSyncExternalStore(subscribe, snapshot);
  return <Panel key={token} token={token} />;
}
function Panel({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<EmailDigestStatus | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const working = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.emailDigestStatus(controller.signal).then(value => { if (!controller.signal.aborted) setStatus(value); }).catch(() => { if (!controller.signal.aborted) setError("Setting could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [open, version]);
  async function change(enabled: boolean, interval?: 1 | 24, retry = false) {
    if (!status || working.current || snapshot() !== token) return;
    working.current = true; setBusy(true); setError("");
    try {
      const result = await (retry ? api.retryEmailDigest() : interval === undefined ? api.setEmailDigest(enabled) : api.setEmailDigest(enabled, interval));
      if (live.current && snapshot() === token) setStatus(result);
    } catch { if (live.current) setError("Change was not confirmed. Refresh status before trying again."); }
    finally { working.current = false; if (live.current) setBusy(false); }
  }
  const time = (value: string | null) => value ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value)) + " UTC" : "Not recorded";
  return <section aria-label="Email notification digest">
    <button className="ph-outline" disabled={busy} aria-expanded={open} onClick={() => { setOpen(value => !value); setStatus(null); setError(""); }}>Email notification digest</button>
    {open && <>
      <p>Enabling allows email digests of new notifications about stays, rentals, and purchases to your verified account address. The digest includes the count of new notifications and a link to this inbox, with no private details.</p>
      <p>Digests are checked once an hour or once a day, up to 20 notifications per message. Changing the frequency reschedules the next check from save time and keeps pending notifications. Enabling starts with new notifications; older ones are not sent. A message already being processed may arrive after disabling. Email digests are not urgent reminders.</p>
      {!status && !error && <p role="status">Loading email settings…</p>}
      {status && <>
        <label>Email digest frequency<select disabled={busy || !!error || (status.enabled && (!status.available || !status.verified))} value={status.interval_hours} onChange={event => void change(status.enabled, Number(event.target.value) as 1 | 24)}><option value={1}>Once an hour</option><option value={24}>Once a day</option></select></label>
        <p>Next scheduled check: {time(status.next_run_at)}. A check does not guarantee sending: new notifications and an active background service are required. A message already in progress uses the previous schedule.</p>
        <p role="status">Email digest is {status.enabled ? "enabled" : "disabled"}.</p>
        {!status.available && <p>Email digest is not enabled on the server.</p>}
        {!status.verified && <p>First <a href="/verify-email">verify your email address</a>.</p>}
        {status.last_status === "failed" && <p role="alert">The last attempt failed. After three consecutive failures, sending is disabled. Check the configuration with an administrator.</p>}
        {status.last_status === "failed" && <div><p>Retrying keeps pending notifications and re-enables future digests. It schedules a job; it does not send immediately. After an unclear SMTP interruption, a duplicate is possible.</p><button disabled={busy || !!error || !status.available || !status.verified} onClick={() => void change(true, undefined, true)}>Retry and enable sending</button></div>}
        <p>Last attempt: {time(status.last_attempt_at)}. Last SMTP acceptance: {time(status.last_accepted_at)}.</p>
        <p>SMTP acceptance does not confirm delivery or reading. A duplicate digest is possible during a connection drop or restart.</p>
        <button disabled={busy || !!error || (!status.enabled && (!status.available || !status.verified))} onClick={() => void change(!status.enabled)}>{status.enabled ? "Disable email digest" : "Enable email digest"}</button>
      </>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => { setStatus(null); setError(""); setVersion(value => value + 1); }}>Refresh email digest status</button>
    </>}
  </section>;
}
