import { useRef, useState } from "react";
import { api, ApiError } from "./api";
import "./saved-properties.css";

export default function SavePropertyButton({ propertyId, title, saved, onChange }: { propertyId: number; title: string; saved: boolean | null; onChange: (saved: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState(false);
  const inFlight = useRef(false);

  async function toggle() {
    if (inFlight.current || saved === null) return;
    setError(""); setLogin(false);
    if (!localStorage.getItem("staysphere_token")) { setLogin(true); setError("Sign in to save this listing."); return; }
    inFlight.current = true; setBusy(true);
    try {
      if (saved) await api.unsaveProperty(propertyId); else await api.saveProperty(propertyId);
      onChange(!saved);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setLogin(status === 401);
      setError(status === 401 ? "Session expired. Please sign in again." : status === 404 ? "This listing is no longer available." : "Could not save change. Please try again.");
    } finally { inFlight.current = false; setBusy(false); }
  }
  return <div className="property-save">
    <button type="button" className="property-save-button" aria-pressed={saved ?? false} aria-label={`${saved ? "Remove from saved" : "Save listing"}: ${title}`} disabled={busy || saved === null} onClick={() => void toggle()}>
      <span aria-hidden="true">{saved ? "♥" : "♡"}</span> {busy ? "Saving…" : saved === null ? "Checking…" : saved ? "Saved" : "Save listing"}
    </button>
    {error && <p role="alert">{error} {login && <a href="/account">Sign in</a>}</p>}
  </div>;
}
