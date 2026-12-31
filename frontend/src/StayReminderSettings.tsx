import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import ReminderHistory from "./ReminderHistory";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}
const snapshot = () => localStorage.getItem("staysphere_token") ?? "";

export default function StayReminderSettings({ viewing = false }: { viewing?: boolean }) {
  const token = useSyncExternalStore(subscribe, snapshot);
  return <Settings key={`${token}:${viewing}`} token={token} viewing={viewing} />;
}

function Settings({ token, viewing }: { token: string; viewing: boolean }) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const live = useRef(true);
  const saving = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    (viewing ? api.viewingReminderPreferences : api.stayReminderPreferences)(controller.signal).then(value => { if (!controller.signal.aborted) setEnabled(value.enabled); })
      .catch(() => { if (!controller.signal.aborted) setError("Setting could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [open, version, viewing]);
  async function save() {
    if (saving.current || enabled === null || snapshot() !== token) return;
    saving.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const next = await (viewing ? api.setViewingReminderPreferences : api.setStayReminderPreferences)(!enabled);
      if (live.current && snapshot() === token) { setEnabled(next.enabled); setMessage("Setting saved."); }
    } catch { if (live.current && snapshot() === token) setError("Change was not confirmed. Refresh settings before trying again."); }
    finally { saving.current = false; if (live.current) setBusy(false); }
  }
  return <section aria-label={viewing ? "Viewing reminders" : "Stay reminders"}>
    <button className="ph-outline" disabled={busy} aria-expanded={open} onClick={() => { setEnabled(null); setError(""); setMessage(""); setOpen(value => !value); }}>{viewing ? "Viewing reminders" : "Check-in & check-out reminders"}</button>
    {open && <div>
      <p>{viewing ? "An in-app reminder arrives within 24 hours before a confirmed viewing when the background service is active. This setting applies to all your rental and purchase inquiries, as well as viewings of your properties." : "An in-app reminder arrives the day before check-in and check-out, starting at 09:00 in the property's timezone, when the background service is active. This setting applies to all your stays and reservations for your properties."}</p>
      <p>Email and push notifications are not sent. Other notifications remain enabled. Disabling does not remove already sent notifications; a reminder already being processed may still arrive.</p>
      {enabled === null && !error && <p role="status">Loading settings…</p>}
      {enabled !== null && <><p role="status">Reminders are {enabled ? "enabled" : "disabled"}.</p><button className="ph-outline" disabled={busy || !!error} onClick={() => void save()}>{enabled ? "Disable reminders" : "Enable reminders"}</button></>}
      {message && <p role="status">{message}</p>}
      {error && <div role="alert"><p>{error}</p><button disabled={busy} onClick={() => { setError(""); setEnabled(null); setVersion(value => value + 1); }}>Refresh setting</button></div>}
      <ReminderHistory viewing={viewing} />
    </div>}
  </section>;
}
