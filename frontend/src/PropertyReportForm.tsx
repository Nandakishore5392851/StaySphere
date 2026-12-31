import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { reportCategories } from "./moderation-types";
import "./moderation.css";

function sessionSnapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribeSession(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("focus", callback);
  };
}
export default function PropertyReportForm({ propertyId }: { propertyId: number }) {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot);
  return <ReportContent key={`${propertyId}:${session}`} propertyId={propertyId} session={session} />;
}
function ReportContent({ propertyId, session }: { propertyId: number; session: string }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<keyof typeof reportCategories>("misleading");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const requestId = useRef("");
  const description = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent && open) confirmation.current?.focus(); }, [sent, open]);
  const fieldId = useId();
  const [invalid, setInvalid] = useState(false);
  function changed() { requestId.current = ""; setError(""); setInvalid(false); }
  function close() { setOpen(false); trigger.current?.focus(); }
  async function submit() {
    if (busy || sessionSnapshot() !== session) return;
    if (details.length > 2000) {
      setInvalid(true); setError("Shorten the description to at most 2000 characters."); description.current?.focus(); return;
    }
    if (details.trim().length < 10) {
      setInvalid(true); setError("Describe the issue with at least 10 characters, excluding leading and trailing spaces.");
      description.current?.focus(); return;
    }
    setBusy(true); setError("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    try { await api.reportProperty(propertyId, { category, details: details.trim(), request_id: requestId.current }); if (sessionSnapshot() === session) setSent(true); }
    catch (err) {
      if (sessionSnapshot() !== session) return;
      setError(err instanceof ApiError && err.status === 429 && err.retryAfter !== undefined ? err.message : err instanceof ApiError && err.status === 401 ? "Sign in to submit a report." : err instanceof ApiError && err.status === 409 ? "You already have a report for this listing or the request changed. Check your reports." : err instanceof ApiError && [400, 404, 429].includes(err.status) ? "Report could not be submitted: listing is unavailable, belongs to you, or the limit of 20 open reports was reached." : "Confirmation was not received. Try again; the same request will not be duplicated.");
    } finally { setBusy(false); }
  }
  return <section className="property-report" aria-label="Report listing">
    <button ref={trigger} className="ph-outline" disabled={busy} aria-expanded={open} aria-controls={`${fieldId}-panel`} onClick={() => setOpen(value => !value)}>Report listing</button>
    <div id={`${fieldId}-panel`} hidden={!open}>
    {open && (sent ? <p ref={confirmation} tabIndex={-1} role="status">Your report has been sent to an administrator. <a href="/moderation">My reports</a></p> : <form noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <p>Reports are reviewed by an administrator. The owner does not receive your details or report text. Do not enter sensitive personal data.</p>
      <fieldset disabled={busy}><label>Reason for report<select value={category} onChange={event => { setCategory(event.target.value as typeof category); changed(); }}>{Object.entries(reportCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Issue description<textarea ref={description} required minLength={10} maxLength={2000} aria-invalid={invalid} aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ""}`} value={details} onChange={event => { setDetails(event.target.value); changed(); }} /></label>
        <p id={`${fieldId}-hint`}>At least 10 characters excluding leading/trailing spaces; max 2000 characters. Entered: {details.length}/2000.</p>
        <button className="ph-primary" type="submit">Submit report</button>
        <button className="ph-outline" type="button" onClick={close}>Close form</button>
      </fieldset>{error && <p id={`${fieldId}-error`} role="alert">{error} {!invalid && <><a href="/account">My account</a> · <a href="/moderation">My reports</a></>}</p>}
    </form>)}
    </div>
  </section>;
}
