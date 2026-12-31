import { useEffect, useRef, useState } from "react";
import { api } from "./api";

export type CalendarSyncStatus = {
  available: boolean; configured: boolean; enabled: boolean; allow_empty: boolean; running: boolean; overdue?: boolean;
  next_run_at: string | null; last_attempt_at: string | null; last_success_at: string | null;
  last_status: "unconfigured" | "pending" | "applied" | "conflict" | "superseded" | "inactive" | "fetch_error" | "key_error" | "blocked_empty";
};
type Action = "connect" | "pause" | "resume" | "refresh" | "disconnect";

export default function OccupancySync(props: { propertyId: number; sourceId: number; busy: boolean; onBusy: (value: boolean) => void; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  return <section aria-label="Automatic calendar refresh">
    <button disabled={props.busy} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "Hide automatic refresh" : "Configure automatic refresh"}</button>
    {open && <SyncPanel {...props} />}
  </section>;
}

function SyncPanel({ propertyId, sourceId, busy, onBusy, onChanged }: { propertyId: number; sourceId: number; busy: boolean; onBusy: (value: boolean) => void; onChanged: () => void }) {
  const [status, setStatus] = useState<CalendarSyncStatus | null>(null);
  const [url, setUrl] = useState("");
  const [empty, setEmpty] = useState(false);
  const [confirm, setConfirm] = useState<"connect" | "disconnect" | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const live = useRef(true);
  const working = useRef(false);
  const generation = useRef(0);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (confirm) cancel.current?.focus(); }, [confirm]);
  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function load() {
      if (reading || working.current) return;
      reading = true;
      const current = generation.current;
      try {
        const next = await api.occupancySyncStatus(propertyId, sourceId, controller.signal);
        if (!controller.signal.aborted && current === generation.current) { setStatus(next); setError(""); }
      } catch { if (!controller.signal.aborted && current === generation.current) setError("Status could not be loaded. Please try again."); }
      finally { reading = false; }
    }
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [propertyId, sourceId, version]);
  async function change(action: Action) {
    if (working.current || busy) return;
    working.current = true; generation.current++; onBusy(true); setError(""); setMessage("");
    try {
      const next = await api.configureOccupancySync(propertyId, sourceId, action, action === "connect" ? url.trim() : undefined, empty);
      if (!live.current) return;
      setStatus(next); setConfirm(null); setUrl(""); onChanged();
      setMessage(action === "refresh" ? "Refresh scheduled. Wait for the background task to run." : "Setting saved.");
    } catch { if (live.current) setError("Change was not confirmed. Check the approved HTTPS domain and server settings, then refresh status before retrying."); }
    finally { working.current = false; if (live.current) onBusy(false); }
  }
  const labels: Record<CalendarSyncStatus["last_status"], string> = {
    unconfigured: "Source is not connected.", pending: "Waiting for first refresh.", applied: "Last automatic refresh succeeded.",
    conflict: "Conflict: previous blocks were kept. Check reservations and review manually.",
    superseded: "Source changed during fetch. A new attempt is scheduled.",
    inactive: "Source or owner changed. Reconnect the calendar.",
    fetch_error: "Calendar fetch or format failed. Previous blocks were kept.",
    key_error: "Saved link could not be decrypted. Contact an administrator or reconnect the calendar.",
    blocked_empty: "An empty snapshot would remove all blocks for this source. Blocks were kept; manual review is required.",
  };
  const time = (value: string | null) => value ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value)) + " UTC" : "Not recorded yet";
  return <div>
    <p>Enabling allows automatic adding and removing of blocks for this source approximately once an hour. Use a full calendar link. Reservations and blocks from other sources are not changed.</p>
    {!status && !error && <p role="status">Loading automatic refresh…</p>}
    {status && <>
      {!status.available && <p>Automatic refresh is currently not enabled on the server.</p>}
      {status.overdue && <p role="alert">Scheduled refresh is more than 15 minutes overdue. Check the background service with an administrator; the last success does not guarantee current availability.</p>}
      <p role="status">{status.configured ? status.enabled ? "Auto-sync is enabled." : "Auto-sync is paused." : "Auto-sync is not configured."} {status.running && "Fetch in progress."} {labels[status.last_status]}</p>
      <p>Last attempt: {time(status.last_attempt_at)}. Last success: {time(status.last_success_at)}. Next scheduled attempt: {time(status.next_run_at)}.</p>
      <p>The scheduled time does not guarantee execution: the background service must be active. This view refreshes every 30 seconds while open. Refresh the blocks list after an import completes.</p>
      {status.configured && <>
        <button disabled={busy || (!status.enabled && !status.available)} onClick={() => void change(status.enabled ? "pause" : "resume")}>{status.enabled ? "Pause auto-sync" : "Resume auto-sync"}</button>
        <button disabled={busy || !status.available || !status.enabled || status.running} onClick={() => void change("refresh")}>Schedule refresh now</button>
        <button disabled={busy} onClick={() => setConfirm("disconnect")}>Remove saved link</button>
        <p>{status.allow_empty ? "An empty calendar may automatically remove all blocks from this source." : "An empty calendar may not automatically remove all blocks from this source."}</p>
      </>}
      <label>HTTPS link for automatic refresh<input type="password" autoComplete="off" maxLength={2048} disabled={busy} value={url} onChange={event => { setUrl(event.target.value); setConfirm(null); }} /></label>
      <label><input type="checkbox" checked={empty} disabled={busy} onChange={event => { setEmpty(event.target.checked); setConfirm(null); }} />Allow an empty calendar to remove all blocks for this source</label>
      <p>The link is stored encrypted on the server and is never shown again. Replacing the link re-enables auto-sync.</p>
      <button disabled={busy || !status.available || !url.trim()} onClick={() => setConfirm("connect")}>Connect and enable auto-sync</button>
      {confirm && <fieldset disabled={busy}><legend>{confirm === "connect" ? `Allow automatic updates for this source? ${empty ? "An empty calendar may remove all of its blocks." : "An empty calendar will not remove all of its blocks without manual review."}` : "Remove the saved link and stop refreshing? Existing blocks remain."}</legend><button onClick={() => void change(confirm)}>Confirm auto-sync setting</button><button ref={cancel} onClick={() => setConfirm(null)}>Cancel setting</button></fieldset>}
    </>}
    <button disabled={busy} onClick={() => { setError(""); setVersion(value => value + 1); }}>Refresh auto-sync status</button>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
