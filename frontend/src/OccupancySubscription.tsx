import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, occupancySubscriptionUrl } from "./api";

export default function OccupancySubscription({ propertyId }: { propertyId: number }) {
  const session = useSyncExternalStore(subscribe, snapshot);
  return <SubscriptionPanel key={`${propertyId}:${session}`} propertyId={propertyId} />;
}
function snapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}
function SubscriptionPanel({ propertyId }: { propertyId: number }) {
  const [open, setOpen] = useState(false);
  return <><button aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "Hide iCal subscription" : "Configure iCal subscription"}</button>{open && <SubscriptionContent propertyId={propertyId} />}</>;
}
function SubscriptionContent({ propertyId }: { propertyId: number }) {
  const session = useRef(snapshot());
  const [active, setActive] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [confirm, setConfirm] = useState<"rotate" | "revoke" | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const link = useRef<HTMLInputElement>(null);
  const request = useRef(false);
  useEffect(() => { if (confirm) cancel.current?.focus(); }, [confirm]);
  useEffect(() => { if (url) link.current?.focus(); }, [url]);
  useEffect(() => {
    let live = true;
    api.occupancyFeedStatus(propertyId).then(value => { if (live) setActive(value.active); })
      .catch(() => { if (live) setError("Subscription status could not be loaded. Please try again."); });
    return () => { live = false; };
  }, [propertyId, version]);
  async function change(action: "rotate" | "revoke") {
    if (request.current || snapshot() !== session.current) return;
    request.current = true; setBusy(true); setError(""); setUrl("");
    try {
      if (action === "rotate") {
        const result = await api.rotateOccupancyFeed(propertyId);
        if (snapshot() !== session.current) return;
        setUrl(occupancySubscriptionUrl(result.path)); setActive(true);
      } else { await api.revokeOccupancyFeed(propertyId); setActive(false); }
      setConfirm(null);
    } catch { setError("Change was not confirmed. Check status or try again. Replacing the link invalidates the previous link."); }
    finally { request.current = false; setBusy(false); }
  }
  return <section aria-label="Availability subscription">
    <h4>Subscription iCal link</h4>
    <p>An external calendar reads current availability for the next 365 days via this link. Refresh frequency is controlled by that calendar; delays may lead to overlapping reservations.</p>
    <p>Anyone with the link can see occupied dates. Keep it private like a password. The link is shown only after creation or rotation. Revoking does not delete already downloaded data.</p>
    {active !== null && <p role="status">{active ? "Subscription is active." : "Subscription is inactive."}</p>}
    <button disabled={busy} onClick={() => { setError(""); setVersion(value => value + 1); }}>Check subscription status</button>
    {active !== null && !confirm && <><button disabled={busy} onClick={() => setConfirm("rotate")}>{active ? "Replace subscription link" : "Create subscription link"}</button>{active && <button disabled={busy} onClick={() => setConfirm("revoke")}>Revoke subscription</button>}</>}
    {confirm && <fieldset disabled={busy}><legend>{confirm === "rotate" ? "The new link immediately invalidates the previous one. Update it in external calendars." : "The previous link stops working. Already imported dates remain in external calendars."}</legend><button onClick={() => void change(confirm)}>Confirm change</button><button ref={cancel} onClick={() => setConfirm(null)}>Cancel</button></fieldset>}
    {url && <label>Secret subscription link<input ref={link} readOnly value={url} onFocus={event => event.target.select()} /></label>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
