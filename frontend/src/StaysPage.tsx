import NightlyPriceBreakdown from "./NightlyPriceBreakdown";
import StayReview from "./StayReview";
import StayDateChanges from "./StayDateChanges";
import StayTimes from "./StayTimes";
import StayReminderSettings from "./StayReminderSettings";
import { useEffect, useState } from "react";
import CalendarDownloadButton from "./CalendarDownloadButton";
import { stayCalendar } from "./calendar-export";
import { api, ApiError } from "./api";
import type { OwnerStayFilters, StayPage } from "./stay-types";
import { displayDate, propertyToday, stayMoney } from "./stay-types";
import "./stays.css";

function OwnerFilters({ page, filters, onChange, loading, onRefresh }: { page: StayPage | null; filters: OwnerStayFilters; onChange: (filters: OwnerStayFilters) => void; loading: boolean; onRefresh: () => void }) {
  return <section className="owner-stay-tools" aria-label="Reservation overview and filters">
    <div className="owner-stay-summary">
      <button aria-pressed={filters.day === "arrivals"} onClick={() => onChange({ ...filters, day: filters.day === "arrivals" ? undefined : "arrivals", status: undefined })}><span>Arriving today</span>{" "}<strong>{loading ? "…" : page?.arrivals_today ?? "—"}</strong></button>
      <button aria-pressed={filters.day === "departures"} onClick={() => onChange({ ...filters, day: filters.day === "departures" ? undefined : "departures", status: undefined })}><span>Departing today</span>{" "}<strong>{loading ? "…" : page?.departures_today ?? "—"}</strong></button>
    </div>
    <p className="stay-legend">Today's overview covers confirmed reservations for the selected property, in the timezone stored on each reservation. Refresh to see the latest status.</p>
    <div className="owner-stay-filters">
      <label>Property<select value={filters.property_id ?? ""} onChange={event => onChange({ ...filters, property_id: event.target.value ? Number(event.target.value) : undefined })}><option value="">All properties with reservations</option>{page?.properties?.map(property => <option key={property.id} value={property.id}>{property.title} · #{property.id}</option>)}</select></label>
      <label>Status<select value={filters.status ?? ""} onChange={event => onChange({ ...filters, status: (event.target.value || undefined) as OwnerStayFilters["status"], day: undefined })}><option value="">All statuses</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></select></label>
      <button className="ph-outline" onClick={() => onChange({})}>Clear filters</button>
      <button className="ph-outline" disabled={loading} onClick={onRefresh}>Refresh overview</button>
    </div>
    {filters.day && <p role="status">{filters.day === "arrivals" ? "Today's arrivals" : "Today's departures"} · In local {filters.day === "arrivals" ? "check-in" : "check-out"} time. <button className="ph-outline" onClick={() => onChange({ ...filters, day: undefined })}>Show all dates</button></p>}
  </section>;
}

export default function StaysPage({ owner = false }: { owner?: boolean }) {
  const [page, setPage] = useState<StayPage | null>(null);
  const [filters, setFilters] = useState<OwnerStayFilters>({});
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    api.myStays(owner, offset, filters, controller.signal).then(result => { if (active) { setPage(result); setLoading(false); } }).catch(err => { if (active) { setLoading(false); setError(err instanceof ApiError && [401, 403].includes(err.status) ? "Sign in with an account that has access to these reservations." : "Reservations could not be loaded. Please try again."); } });
    return () => { active = false; controller.abort(); };
  }, [owner, offset, version, filters]);
  function reload(nextOffset = offset) { setLoading(true); setError(""); setOffset(nextOffset); setVersion(value => value + 1); }
  function changeFilters(next: OwnerStayFilters) { setLoading(true); setError(""); setFilters(next); setOffset(0); }
  async function cancel(id: number) {
    setBusy(true); setError("");
    try { await api.cancelStay(id); setConfirmId(null); reload(); }
    catch { setError("Cancellation failed. It is only possible before the arrival date. Try again or contact the host."); }
    finally { setBusy(false); }
  }
  return <div className="stay-page"><header><a href="/" className="ph-brand">⌂ staysphere.</a><a href={owner ? "/owner" : "/account"}>{owner ? "Owner panel" : "My account"} ↗</a></header><main id="main-content" tabIndex={-1}><p className="ph-eyebrow">SHORT STAYS</p><h1>{owner ? "Reservations for your properties" : "My stays"}</h1><p>{owner ? "Overview of arrivals and departures for your properties." : "Confirmed stays, agreed prices, and cancellation in one place."}</p><nav className="stay-page-nav"><a href="/account/notifications">Notifications</a><a href="/">Find a stay</a><a href="/stays">My stays</a><a href="/owner/stays">For hosts</a></nav>
      {owner && <><p><a href="/owner/analytics">Listing and reservation analytics ↗</a></p><OwnerFilters page={page} filters={filters} onChange={changeFilters} loading={loading || !!error} onRefresh={() => reload()} /></>}
      {error && <div role="alert"><p>{error}</p><a href="/account">Open account / sign in ↗</a><button className="ph-outline" onClick={() => reload()}>Try again</button></div>}
      {loading ? <p role="status">Loading reservations…</p> : !error && page && <><p>Total: {page.total}</p>{page.items.length === 0 && <p>No reservations to display yet.</p>}<div className="stay-list">{page.items.map(stay => <article key={stay.id}><div className="stay-row"><span className={`stay-status ${stay.status}`}>#{stay.id} · {stay.status === "cancelled" ? "Cancelled" : "Confirmed"}</span><strong>{stayMoney(stay.total_cents, stay.currency)}</strong></div><h2>{stay.title}</h2><p>{stay.city}</p><dl className="stay-dates"><div><dt>Check-in</dt><dd>{displayDate(stay.check_in)}</dd></div><div><dt>Check-out</dt><dd>{displayDate(stay.check_out)}</dd></div></dl><StayTimes {...stay} /><NightlyPriceBreakdown prices={stay.nightly_prices} currency={stay.currency} />{owner && <a className="stay-block-link" href={`/owner?blocks=${stay.property_id}`}>Manage blocks</a>}<p>{stay.guests} guests · Pay at the property</p><a href={`mailto:${encodeURIComponent(owner ? stay.guest_email ?? stay.contact_email : stay.contact_email)}`}>{owner ? "Contact guest" : "Contact host"} ↗</a>{stay.status === "confirmed" && <CalendarDownloadButton create={() => stayCalendar(stay, window.location.origin, owner)} />}{!owner && stay.status === "confirmed" && stay.check_out < propertyToday(stay.timezone) && <StayReview stayId={stay.id} />}{!owner && stay.status === "confirmed" && stay.check_in > propertyToday(stay.timezone) && <div className="stay-cancel">{confirmId === stay.id ? <><p>Confirm free cancellation of this stay.</p><button disabled={busy} onClick={() => cancel(stay.id)}>Confirm cancellation</button><button disabled={busy} onClick={() => setConfirmId(null)}>Cancel</button></> : <button onClick={() => setConfirmId(stay.id)}>Cancel reservation</button>}</div>}<StayDateChanges stay={stay} owner={owner} onChanged={() => reload()} /></article>)}</div><nav className="ph-pagination" aria-label="Reservation pages"><button className="ph-outline" disabled={offset === 0 || busy} onClick={() => reload(Math.max(0, offset - 20))}>Previous</button><button className="ph-outline" disabled={!page.has_next || busy} onClick={() => reload(offset + 20)}>Next</button></nav></>}
      <StayReminderSettings />
    </main></div>;
}
