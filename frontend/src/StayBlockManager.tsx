import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyListing } from "./property-types";
import type { StayBlockPage } from "./stay-types";
import { displayDate, propertyToday, shiftDate } from "./stay-types";
import OccupancyCalendarExport from "./OccupancyCalendarExport";
import OccupancySubscription from "./OccupancySubscription";
import OccupancyImport from "./OccupancyImport";

export default function StayBlockManager({ property }: { property: PropertyListing }) {
  const today = propertyToday(property.timezone);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(shiftDate(today, 1));
  const [reason, setReason] = useState("");
  const [page, setPage] = useState<StayBlockPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<number | null>(null);
  const inFlight = useRef(false);
  const request = useRef<{ body: string; id: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api.stayBlocks(property.id, offset, controller.signal).then(result => {
      if (!controller.signal.aborted) { setPage(result); setLoading(false); }
    }).catch(() => { if (!controller.signal.aborted) { setLoading(false); setError("Blocks could not be loaded. Check your sign-in and try again."); } });
    return () => controller.abort();
  }, [property.id, offset, version]);
  function refresh(next = offset) { setLoading(true); setError(""); setOffset(next); setVersion(value => value + 1); }
  async function create() {
    if (inFlight.current) return;
    if (end <= start) { setError("Block end date must be after start date."); return; }
    const data = { check_in: start, check_out: end, reason: reason.trim() };
    const body = JSON.stringify(data);
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
    inFlight.current = true; setBusy(true); setError(""); setMessage("");
    try {
      await api.createStayBlock(property.id, { ...data, request_id: request.current.id });
      request.current = null; setReason(""); setMessage("Dates blocked."); refresh(0);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "Dates overlap a reservation or block, or the request was already used. Refresh blocks and check reservations." : err instanceof ApiError && [400, 422].includes(err.status) ? "Check dates: from today up to one year ahead." : "Block was not saved. Please try again.");
    } finally { inFlight.current = false; setBusy(false); }
  }
  async function remove(id: number) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setMessage("");
    try {
      await api.removeStayBlock(property.id, id); setConfirm(null); setMessage("Block removed.");
      refresh(page?.items.length === 1 && offset > 0 ? offset - 20 : offset);
    } catch { setError("Removal failed. Please try again."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <section className="ph-property-form" aria-label={`Blocks: ${property.title}`}>
    <h3>Availability: {property.title}</h3>
    {property.offer_type === "short_stay" && <OccupancyCalendarExport key={property.id} propertyId={property.id} />}
    {property.offer_type === "short_stay" && <OccupancySubscription key={`feed-${property.id}`} propertyId={property.id} />}
    {property.offer_type === "short_stay" && <OccupancyImport propertyId={property.id} onImported={() => refresh(0)} />}
    <p>Blocks apply to all listings for the same property. The end date is not blocked and can be a new check-in. The reason is visible only to you and administrators.</p>
    <p>Time zone: {property.timezone ?? "Europe/Paris"}. Existing reservations are not cancelled by a block.</p>
    {property.offer_type === "short_stay" && <form onSubmit={event => { event.preventDefault(); void create(); }}>
      <fieldset disabled={busy}>
        <label>Block start<input type="date" required min={today} max={shiftDate(today, 364)} value={start} onChange={event => setStart(event.target.value)} /></label>
        <label>Block end<input type="date" required min={start ? shiftDate(start, 1) : today} max={shiftDate(today, 365)} value={end} onChange={event => setEnd(event.target.value)} /></label>
        <label className="ph-form-wide">Private reason (optional)<input maxLength={300} value={reason} onChange={event => setReason(event.target.value)} /></label>
      </fieldset>
      <button className="ph-primary" disabled={busy}>Block dates</button>
    </form>}
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {loading ? <p role="status">Loading blocks…</p> : page && <>
      <p>Active blocks: {page.total}</p>
      {page.items.map(block => <div className="ph-owner-listing" key={block.id}><p>{displayDate(block.check_in)} — {displayDate(block.check_out)}<br />{block.reason || "No note"}</p>{confirm === block.id ? <div><p>Remove this block?</p><button disabled={busy} onClick={() => void remove(block.id)}>Confirm removal</button><button disabled={busy} onClick={() => setConfirm(null)}>Cancel</button></div> : <button disabled={busy} onClick={() => setConfirm(block.id)}>Remove block</button>}</div>)}
    </>}
    <div className="ph-pagination"><button disabled={busy || loading || offset === 0} onClick={() => refresh(offset - 20)}>Previous blocks</button><button disabled={busy || loading} onClick={() => refresh()}>Refresh blocks</button><button disabled={busy || loading || !page?.has_next} onClick={() => refresh(offset + 20)}>Next blocks</button></div>
  </section>;
}
