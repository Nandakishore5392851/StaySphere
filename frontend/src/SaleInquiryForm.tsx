import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyListing } from "./property-types";
import "./stays.css";
import "./rentals.css";

export default function SaleInquiryForm({ property }: { property: PropertyListing }) {
  const fieldId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const confirmation = useRef<HTMLElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState(false);
  const request = useRef<{ body: string; id: string } | null>(null);
  useEffect(() => { if (sent) confirmation.current?.focus(); }, [sent]);
  async function submit() {
    if (busy) return;
    const body = message.trim();
    if (Array.from(body).length < 10 || Array.from(body).length > 3000) {
      setInvalid(true);
      setError("Enter a message between 10 and 3000 characters, excluding leading and trailing spaces.");
      input.current?.focus(); return;
    }
    setInvalid(false);
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
    setBusy(true); setError(""); setLogin(false);
    try { await api.createSaleInquiry(property.id, { message: body, request_id: request.current.id }); setSent(true); }
    catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setLogin(status === 401);
      setError(err instanceof ApiError && status === 429 ? err.message : status === 401 ? "Sign in to send a purchase inquiry." : status === 409 ? "You already have an active inquiry for this property. Check your inquiries." : [400, 404].includes(status) ? "This listing is unavailable for purchase inquiries or belongs to you. Refresh the listing." : "Confirmation was not received. Try again; the same inquiry will not be duplicated.");
    } finally { setBusy(false); }
  }
  if (sent) return <section ref={confirmation} tabIndex={-1} className="stay-success" role="status"><h4>Purchase inquiry sent</h4><p>Track the owner's reply and viewing proposal in your inquiries.</p><a href="/sales">My purchase inquiries</a></section>;
  return <section className="stay-booking rental-form" aria-label={`Purchase inquiry: ${property.title}`}><h4>Interested in buying?</h4><p>Send a question and arrange a viewing. An inquiry does not reserve the property, does not constitute a purchase contract, and nothing is charged.</p>
    <form noValidate onSubmit={event => { event.preventDefault(); void submit(); }}><fieldset disabled={busy}><label>Message to seller<textarea ref={input} required aria-invalid={invalid} aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ""}`} rows={4} value={message} onChange={event => { setMessage(event.target.value); setInvalid(false); setError(""); }} placeholder="Ask questions about the property and share when you are available for a viewing." /></label><p id={`${fieldId}-hint`}>10–3000 characters excluding leading/trailing spaces. Entered: {Array.from(message.trim()).length}/3000.</p><button className="ph-primary" type="submit">{busy ? "Sending…" : "Send purchase inquiry"}</button></fieldset></form>
    {error && <p id={`${fieldId}-error`} role="alert">{error} {login && <a href="/account">Sign in</a>}</p>}<a href="/sales">My purchase inquiries</a>
  </section>;
}
