import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyListing } from "./property-types";
import RentalTermsDisplay from "./RentalTermsDisplay";
import { propertyToday } from "./stay-types";
import "./stays.css";
import "./rentals.css";

export default function RentalInquiryForm({ property }: { property: PropertyListing }) {
  const fieldId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const confirmation = useRef<HTMLElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [moveIn, setMoveIn] = useState("");
  const [months, setMonths] = useState(Math.max(12, property.minimum_rental_months ?? 1));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState(false);
  const request = useRef<{ body: string; id: string } | null>(null);

  const today = propertyToday(property.timezone ?? "Europe/Paris");
  const earliest = property.available_from && property.available_from > today ? property.available_from : today;

  useEffect(() => { if (sent) confirmation.current?.focus(); }, [sent]);

  async function submit() {
    if (busy) return;
    const length = Array.from(message.trim()).length;
    if (length < 10 || length > 3000) {
      setInvalid(true); setLogin(false);
      setError("Enter a message between 10 and 3000 characters, excluding leading and trailing spaces.");
      input.current?.focus(); return;
    }
    setInvalid(false);
    setBusy(true); setError(""); setLogin(false);
    const data = { move_in: moveIn, duration_months: months, message: message.trim() };
    const body = JSON.stringify(data);
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
    try {
      await api.createRentalInquiry(property.id, { ...data, request_id: request.current.id });
      setSent(true);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setLogin(status === 401);
      setError(err instanceof ApiError && status === 429 ? err.message : status === 401 ? "Sign in to send an inquiry." : status === 409 ? "You already have an active inquiry for this property. Check your inquiries." : status === 400 ? "Check availability and minimum rental duration. Refresh the listing if terms changed. You cannot inquire about your own listing." : "Inquiry was not sent. Try again; your entered details are preserved in the form.");
    } finally { setBusy(false); }
  }

  if (sent) return <section ref={confirmation} tabIndex={-1} className="stay-success" role="status"><h4>Inquiry sent to the owner</h4><p>Track replies and viewing proposals in your inquiries.</p><a href="/rentals">My rental inquiries</a></section>;
  return <section className="stay-booking rental-form" aria-label={`Rental inquiry: ${property.title}`}>
    <h4>Interested in a long-term rental?</h4>
    <p>Send an inquiry and arrange a viewing. Sending an inquiry does not reserve the property and nothing is charged.</p>
    <RentalTermsDisplay terms={property} currency={property.currency} />
    <form onSubmit={event => { event.preventDefault(); void submit(); }}><fieldset disabled={busy}>
      <label>Preferred move-in<input type="date" required min={earliest} value={moveIn} onChange={event => setMoveIn(event.target.value)} /></label>
      <label>Rental duration (months)<input type="number" required min={property.minimum_rental_months ?? 1} max={120} value={months} onChange={event => setMonths(Number(event.target.value))} /></label>
      <label>Message to owner<textarea ref={input} aria-required="true" aria-invalid={invalid} aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ""}`} rows={4} value={message} onChange={event => { setMessage(event.target.value); setInvalid(false); setError(""); }} placeholder="Introduce yourself and share when you are available for a viewing." /></label>
      <p id={`${fieldId}-hint`}>10–3000 characters excluding leading/trailing spaces. Entered: {Array.from(message.trim()).length}/3000.</p>
      <button type="submit" className="ph-primary">{busy ? "Sending…" : "Send rental inquiry"}</button>
    </fieldset></form>
    {error && <p id={`${fieldId}-error`} role="alert">{error} {login && <a href="/account">Sign in</a>}</p>}
    <a href="/rentals">My rental inquiries</a>
  </section>;
}
