import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import NightlyPriceBreakdown from "./NightlyPriceBreakdown";
import StayTimes from "./StayTimes";
import type { Stay, StayChangePage, StayQuote } from "./stay-types";
import { displayDate, propertyToday, shiftDate, stayMoney } from "./stay-types";

const labels = { pending: "Awaiting owner", accepted: "Approved", declined: "Declined", withdrawn: "Withdrawn", expired: "No longer active" };

export default function StayDateChanges({ stay, owner, onChanged }: { stay: Stay; owner: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  return <section className="stay-changes" aria-label={`Date changes for reservation ${stay.id}`}>
    <button className="ph-outline" aria-expanded={open} onClick={() => setOpen(value => !value)}>Date changes</button>
    {open && <ChangePanel key={`${stay.check_in}:${stay.check_out}:${stay.status}`} stay={stay} owner={owner} onChanged={onChanged} />}
  </section>;
}

function ChangePanel({ stay, owner, onChanged }: { stay: Stay; owner: boolean; onChanged: () => void }) {
  const [page, setPage] = useState<StayChangePage | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [arrival, setArrival] = useState(stay.check_in);
  const [departure, setDeparture] = useState(stay.check_out);
  const [quote, setQuote] = useState<StayQuote | null>(null);
  const [consent, setConsent] = useState(false);
  const requestId = useRef("");
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    api.stayChanges(stay.id, offset, controller.signal).then(result => {
      if (!controller.signal.aborted) { setPage(result); setLoading(false); }
    }).catch(() => { if (!controller.signal.aborted) { setError("Requests could not be loaded. Refresh history and try again."); setLoading(false); } });
    return () => controller.abort();
  }, [stay.id, offset, version]);
  function refresh(nextOffset = 0) { setLoading(true); setError(""); setOffset(nextOffset); setVersion(value => value + 1); }
  function invalidate() { setQuote(null); setConsent(false); setError(""); setMessage(""); }
  async function check() {
    if (busy) return;
    setBusy(true); invalidate();
    try {
      const result = await api.stayChangeQuote(stay.id, { check_in: arrival, check_out: departure, guests: stay.guests });
      if (mounted.current) { requestId.current = crypto.randomUUID(); setQuote(result); }
    } catch { if (mounted.current) setError("The new dates are unavailable or do not meet the current stay rules. Check the dates and try again."); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function send() {
    if (!quote || !consent || busy) return;
    setBusy(true); setError("");
    try {
      const result = await api.requestStayChange(stay.id, { check_in: arrival, check_out: departure, guests: stay.guests, quote, request_id: requestId.current });
      if (mounted.current) {
        setQuote(null); setConsent(false);
        setMessage(result.status === "pending" ? "Request sent. Your existing dates remain confirmed until the owner approves the change." : `Request status: ${labels[result.status]}.`);
        refresh();
        if (result.status !== "pending") onChanged();
      }
    } catch (err) {
      if (mounted.current) {
        if (err instanceof ApiError && [400, 404, 409, 422].includes(err.status)) { setQuote(null); setConsent(false); setError("Reservation status, availability, or price has changed. Refresh history and recheck the dates."); }
        else setError("Confirmation was not received. Try again; the same request will not be duplicated.");
      }
    } finally { if (mounted.current) setBusy(false); }
  }
  async function decide(id: number, action: "accept" | "decline" | "withdraw") {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await api.decideStayChange(stay.id, id, action);
      if (mounted.current) { refresh(); onChanged(); }
    } catch { if (mounted.current) setError("Change was not confirmed. If the price or availability changed, the guest should withdraw the request and send a new one. Refresh before retrying."); }
    finally { if (mounted.current) setBusy(false); }
  }
  const eligible = stay.status === "confirmed" && stay.check_in > propertyToday(stay.timezone);
  const pending = page?.items.some(item => item.status === "pending");
  return <div>
    {!message && <p>The guest count stays the same. A request does not hold the new dates: your current reservation remains valid until the owner approves the change. The new price is calculated under current terms, paid at the property.</p>}
    <button className="ph-outline" disabled={busy || loading} onClick={() => refresh()}>Refresh change history</button>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {loading ? <p role="status">Loading requests…</p> : page && <>
      {!page.items.length && <p>No date change requests.</p>}
      {page.items.map(item => <div className="stay-change-item" key={item.id}>
        <h3>Request #{item.id} · {labels[item.status]}</h3>
        <p>Before change: {displayDate(item.original.check_in)} — {displayDate(item.original.check_out)} · {stayMoney(item.original.total_cents, item.original.currency)}</p>
        <p>Proposal: {displayDate(item.check_in)} — {displayDate(item.check_out)} · <strong>{stayMoney(item.quote.total_cents, item.quote.currency)}</strong></p>
        <StayTimes {...item.quote} /><NightlyPriceBreakdown prices={item.quote.nightly_prices} currency={item.quote.currency} />
        {item.status === "pending" && eligible && <div className="stay-change-actions">{owner ? <><button className="ph-outline" disabled={busy} onClick={() => decide(item.id, "accept")}>Approve dates and price</button><button className="ph-outline" disabled={busy} onClick={() => decide(item.id, "decline")}>Decline request</button></> : <button className="ph-outline" disabled={busy} onClick={() => decide(item.id, "withdraw")}>Withdraw request</button>}</div>}
      </div>)}
      {(offset > 0 || page.has_next) && <nav aria-label="Date change pages"><button className="ph-outline" disabled={busy || offset === 0} onClick={() => refresh(Math.max(0, offset - 20))}>Newer requests</button><button className="ph-outline" disabled={busy || !page.has_next} onClick={() => refresh(offset + 20)}>Older requests</button></nav>}
      {!owner && eligible && !pending && offset === 0 && <form onSubmit={event => { event.preventDefault(); void check(); }}>
        <fieldset disabled={busy}><legend>Propose new dates</legend>
          <label>New check-in<input type="date" required min={shiftDate(propertyToday(stay.timezone), 1)} value={arrival} onChange={event => { setArrival(event.target.value); invalidate(); }} /></label>
          <label>New check-out<input type="date" required min={arrival ? shiftDate(arrival, 1) : undefined} value={departure} onChange={event => { setDeparture(event.target.value); invalidate(); }} /></label>
          <button className="ph-outline" type="submit">Check new dates and price</button>
        </fieldset>
        {quote && <div className="stay-quote"><p>Previous price: {stayMoney(stay.total_cents, stay.currency)}</p><strong>New price: {stayMoney(quote.total_cents, quote.currency)}</strong><StayTimes {...quote} /><NightlyPriceBreakdown prices={quote.nightly_prices} currency={quote.currency} />
          <label><input type="checkbox" disabled={busy} checked={consent} onChange={event => setConsent(event.target.checked)} />I accept the new price and terms if the owner approves the change.</label>
          <button className="ph-primary" type="button" disabled={busy || !consent} onClick={send}>Send change request</button>
        </div>}
      </form>}
    </>}
  </div>;
}
