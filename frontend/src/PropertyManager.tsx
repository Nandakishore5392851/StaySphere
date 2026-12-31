import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import { offerLabels, priceUnits, propertyPrice } from "./property-types";
import type { OfferType, PropertyInput, PropertyListing, PropertyPage } from "./property-types";
import type { OwnerVenue } from "./types";
import "./property-home.css";
import ListingCompleteness from "./ListingCompleteness";
import type { PropertyPhoto } from "./property-types";
import PropertyDetailFields from "./PropertyDetailFields";
import RentalTermsFields from "./RentalTermsFields";
import { readRentalTerms } from "./rental-terms";
import SeasonalRateFields from "./SeasonalRateFields";
import { readSeasonalRates } from "./seasonal-rates";
import { readDetails } from "./property-details";
import PropertyMapLocationFields from "./PropertyMapLocationFields";

const StayBlockManager = lazy(() => import("./StayBlockManager"));
const PropertyPhotoManager = lazy(() => import("./PropertyPhotoManager"));

export default function PropertyManager({ venues }: { venues: OwnerVenue[] }) {
  const [page, setPage] = useState<PropertyPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<PropertyListing | "new" | null>(null);
  const [hintFields, setHintFields] = useState<FormData | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(() => {
    const id = new URLSearchParams(window.location.search).get("blocks");
    return id && (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) ? "The link to blocks is invalid." : "";
  });
  const [message, setMessage] = useState("");
  const [type, setType] = useState<OfferType>("short_stay");
  const [blockListing, setBlockListing] = useState<PropertyListing | null>(null);
  const photoPanel = useRef<HTMLDivElement>(null);
  const [photoListing, setPhotoListing] = useState<PropertyListing | null>(null);

  useEffect(() => { if (photoListing) photoPanel.current?.focus(); }, [photoListing]);

  const updatePhotos = useCallback((id: number, photos: PropertyPhoto[]) => {
    setEditing(value => value && value !== "new" && value.id === id ? { ...value, photos } : value);
    setPage(value => value ? { ...value, items: value.items.map(item => item.id === id ? { ...item, photos } : item) } : value);
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("blocks");
    if (!id) return;
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return;
    const controller = new AbortController();
    api.ownerProperty(Number(id), controller.signal).then(listing => {
      if (!controller.signal.aborted) setBlockListing(listing);
    }).catch(() => { if (!controller.signal.aborted) setError("Blocks could not be opened. Check that you have access to this listing and refresh the page."); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.ownerProperties(offset).then(result => {
      if (!cancelled) { setPage(result); setLoading(false); }
    }).catch(() => {
      if (!cancelled) { setError("Listings could not be loaded. Please try again."); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [offset, version]);

  function refresh(nextOffset = offset) {
    setError(""); setLoading(true); setOffset(nextOffset); setVersion(value => value + 1);
  }

  function updateHints(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    setHintFields(new FormData(form));
    if (event.target instanceof HTMLSelectElement && event.target.name === "offer_type") {
      // Read again after the offer-specific fields have mounted or unmounted.
      requestAnimationFrame(() => { if (form.isConnected) setHintFields(new FormData(form)); });
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (type === "short_stay" && Number(fields.get("advance_notice_days")) + Number(fields.get("minimum_nights")) > Number(fields.get("booking_window_days"))) {
      setError("The booking window must cover the advance notice and minimum nights."); return;
    }
    let seasonalRates;
    try { seasonalRates = type === "short_stay" ? readSeasonalRates(fields) : []; }
    catch (err) { setError(err instanceof Error ? err.message : "Check seasonal prices."); return; }
    const data: PropertyInput = {
      map_latitude: fields.get("map_enabled") === "on" ? Number(fields.get("map_latitude")) : null,
      map_longitude: fields.get("map_enabled") === "on" ? Number(fields.get("map_longitude")) : null,
      seasonal_rates: seasonalRates,
      ...readDetails(fields),
      ...readRentalTerms(fields, type === "long_term"),
      venue_id: Number(fields.get("venue_id")), title: String(fields.get("title")),
      description: String(fields.get("description")), city: String(fields.get("city")),
      offer_type: type, area_sqm: Number(fields.get("area_sqm")), rooms: Number(fields.get("rooms")),
      price_cents: Math.round(Number(fields.get("price")) * 100),
      currency: String(fields.get("currency")) as PropertyInput["currency"],
      contact_email: String(fields.get("contact_email")), is_published: fields.get("is_published") === "on",
      booking_enabled: type === "short_stay" && fields.get("booking_enabled") === "on",
      max_guests: Number(fields.get("max_guests") ?? current?.max_guests ?? 2),
      minimum_nights: Number(fields.get("minimum_nights") ?? current?.minimum_nights ?? 1),
      maximum_nights: Number(fields.get("maximum_nights") ?? current?.maximum_nights ?? 90),
      preparation_days: type === "short_stay" ? Number(fields.get("preparation_days") ?? 0) : 0,
      advance_notice_days: type === "short_stay" ? Number(fields.get("advance_notice_days") ?? 1) : 1,
      booking_window_days: type === "short_stay" ? Number(fields.get("booking_window_days") ?? 365) : 365,
      timezone: String(fields.get("timezone") ?? current?.timezone ?? "Europe/Paris"),
      check_in_time: type === "short_stay" ? String(fields.get("check_in_time") ?? "") || null : null,
      check_out_time: type === "short_stay" ? String(fields.get("check_out_time") ?? "") || null : null,
    };
    setBusy(true); setError(""); setMessage("");
    try {
      if (editing && editing !== "new") await api.updateProperty(editing.id, data);
      else await api.createProperty(data);
      setEditing(null); setMessage(data.is_published ? "Listing published on the home page." : "Draft saved. It is not visible to visitors."); refresh(0);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 && err.message.startsWith("Listing suspended") ? "Listing is suspended. Save changes as a draft and open moderation to request a re-review." : err instanceof ApiError && err.status === 422 ? "Check all fields, time zone, and stay rules. Description must be at least 20 characters and contact must be a valid email." : err instanceof ApiError && err.status === 409 ? "The venue has hourly resources or the listing has reservations or active blocks. Use a venue without hourly resources for nightly stays. Remove blocks before changing venue; a listing with reservation history cannot change venue." : "Saving failed. Check your sign-in and try again.");
    } finally { setBusy(false); }
  }

  const current = editing && editing !== "new" ? editing : null;
  return <section className="ph-manager owner-panel" aria-label="Property listings">
    <p><a href="/moderation">Reports, decisions, and listing re-reviews ↗</a></p>
    <p><a href="/account/notifications">Booking and inquiry notifications</a></p>
    <p><a href="/owner/analytics">Listing and reservation analytics ↗</a></p>
    <div className="ph-section-heading"><div><p className="eyebrow">PROPERTIES</p><h2>Your listings</h2></div><button className="button primary" disabled={!venues.length || busy} onClick={() => { setHintFields(null); setEditing("new"); setType("short_stay"); setError(""); setMessage(""); }}>New listing</button></div>
    <p className="muted-copy">Link a listing to your venue, set the price, and publish for sale or rent. <a href="/">View public listings ↗</a></p>
    <p><a href="/owner/stays">View property reservations ↗</a> · <a href="/owner/rentals">Long-term rental inquiries ↗</a> · <a href="/owner/sales">Sale inquiries ↗</a></p>
    {!venues.length && <p>First add a venue using the “Add venue” button, then create a listing.</p>}
    {error && <p role="alert" className="error-message">{error}</p>}
    {message && <p role="status">{message}</p>}
    {blockListing && <><Suspense fallback={<p role="status">Loading...</p>}><StayBlockManager key={blockListing.id} property={blockListing} /></Suspense><button className="ph-outline" onClick={() => setBlockListing(null)}>Close blocks</button></>}
    {photoListing && <div ref={photoPanel} tabIndex={-1}><Suspense fallback={<p role="status">Loading photos…</p>}><PropertyPhotoManager key={photoListing.id} propertyId={photoListing.id} title={photoListing.title} onPhotosChange={updatePhotos} /></Suspense><button className="ph-outline" type="button" onClick={() => setPhotoListing(null)}>Close photos</button></div>}
    {editing && <form key={current?.id ?? "new"} className="ph-property-form" onChange={updateHints} onSubmit={save}>
      <h3>{current ? "Edit listing" : "New property"}</h3>
      <ListingCompleteness listing={current} fields={hintFields} type={type} busy={busy} onPhotos={() => { if (current) setPhotoListing(current); }} />
      <fieldset disabled={busy}>
        <label>Venue<select name="venue_id" required defaultValue={current?.venue_id ?? venues[0]?.id}>{venues.map(v => <option value={v.id} key={v.id}>{v.name}</option>)}</select></label>
        <label>Offer type<select name="offer_type" value={type} onChange={e => setType(e.target.value as OfferType)}>{(Object.keys(offerLabels) as OfferType[]).map(value => <option key={value} value={value}>{offerLabels[value]}</option>)}</select></label>
        <label>Listing title<input name="title" minLength={3} maxLength={160} required defaultValue={current?.title} /></label>
        <label>City or destination<input name="city" minLength={2} maxLength={100} required defaultValue={current?.city} /></label>
        <label>Area (m²)<input name="area_sqm" type="number" min={1} max={100000} step={1} required defaultValue={current?.area_sqm} /></label>
        <label>Rooms (0 for studio)<input name="rooms" type="number" min={0} max={100} step={1} required defaultValue={current?.rooms} /></label>
        <label>Price / {priceUnits[type]}<input name="price" type="number" min="0.01" max="10000000000" step="0.01" required defaultValue={current ? current.price_cents / 100 : undefined} /></label>
        <label>Currency<select name="currency" defaultValue={current?.currency ?? "EUR"}><option>EUR</option><option>GBP</option><option>USD</option></select></label>
        <label className="ph-form-wide">Description<textarea name="description" minLength={20} maxLength={5000} rows={4} required defaultValue={current?.description} /></label>
        <label className="ph-form-wide">Public contact email<input name="contact_email" type="email" maxLength={254} required defaultValue={current?.contact_email} /><small>This address will be visible to visitors when you publish the listing.</small></label>
        <label className="ph-publish ph-form-wide"><input name="is_published" type="checkbox" defaultChecked={current?.is_published ?? false} />Publish listing (uncheck to withdraw from public listings)</label>
        <PropertyDetailFields value={current ?? {}} />
        <PropertyMapLocationFields key={current?.id ?? "new"} value={current ?? null} />
        {type === "long_term" && <RentalTermsFields value={current ?? {}} />}
        {type === "short_stay" && <>
          <SeasonalRateFields rates={current?.seasonal_rates ?? []} />
          <label>Preparation gap (days)<input name="preparation_days" type="number" min={0} max={7} required defaultValue={current?.preparation_days ?? 0} /><small>0 allows same-day turnover. For the same venue, the longest gap among booking-enabled listings (including drafts) applies. Existing reservations remain unchanged.</small></label>
          <label>Advance notice (days ahead)<input name="advance_notice_days" type="number" min={1} max={90} required defaultValue={current?.advance_notice_days ?? 1} /></label>
          <label>Booking window (days ahead)<input name="booking_window_days" type="number" min={2} max={365} required defaultValue={current?.booking_window_days ?? 365} /></label>
          <small className="ph-form-wide">The window is counted from today in the property's timezone and must cover advance notice and minimum stay. Changes apply to new reservations; existing ones remain unchanged.</small>
          <label>Check-in from<input name="check_in_time" type="time" step="60" defaultValue={current ? current.check_in_time ?? "" : "14:00"} /></label>
          <label>Check-out by<input name="check_out_time" type="time" step="60" defaultValue={current ? current.check_out_time ?? "" : "11:00"} /></label>
          <small className="ph-form-wide">Enter both times or leave both empty to arrange with the guest. They apply in the property's timezone. Changes apply only to new reservations.</small>
          <label>Max guests<input name="max_guests" type="number" min={1} max={100} required defaultValue={current?.max_guests ?? 2} /></label>
          <label>Minimum nights<input name="minimum_nights" type="number" min={1} max={30} required defaultValue={current?.minimum_nights ?? 1} /></label>
          <label>Maximum nights<input name="maximum_nights" type="number" min={1} max={90} required defaultValue={current?.maximum_nights ?? 90} /><small>From 1 to 90, at least the minimum nights. Changes apply to new reservations.</small></label>
          <label className="ph-form-wide">Time zone<input name="timezone" required defaultValue={current?.timezone ?? "Europe/Paris"} maxLength={64} /><small>For example Europe/Paris, Europe/Prague, or Europe/Athens.</small></label>
          <label className="ph-publish ph-form-wide"><input name="booking_enabled" type="checkbox" defaultChecked={current?.booking_enabled ?? false} />Enable entire-apartment bookings with payment at the property</label>
        </>}
      </fieldset>
      {type === "short_stay" && <p className="muted-copy">Price is per night. All listings linked to the same venue share availability for one entire apartment. Reservations are confirmed immediately, with free cancellation before the arrival date and payment at the property.</p>}
      <div className="ph-form-actions"><button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save listing"}</button><button className="ph-outline" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button></div>
    </form>}
    {loading ? <p role="status">Loading listings…</p> : <>
      {page?.items.map(p => <article key={p.id} className="ph-owner-listing"><div><strong>{p.title}</strong><p>{p.city} · {offerLabels[p.offer_type]} · {propertyPrice(p)} / {priceUnits[p.offer_type]}</p><small>{p.is_published ? "Published" : "Draft"}</small></div><a className="ph-outline" href={`/owner/properties/${p.id}/preview`} aria-label={`Preview: ${p.title}`}>Preview listing</a><button className="ph-outline" disabled={busy} aria-label={`Blocks: ${p.title}`} onClick={() => setBlockListing(p)}>Availability</button><button className="ph-outline" disabled={busy} aria-label={`Photos: ${p.title}`} onClick={() => setPhotoListing(p)}>Photos</button><button className="ph-outline" disabled={busy} onClick={() => { setHintFields(null); setEditing(p); setType(p.offer_type); setError(""); setMessage(""); }} aria-label={`Edit: ${p.title}`}>Edit</button></article>)}
      {page?.total === 0 && <p>You have no listings yet. Create your first and save it as a draft or publish it.</p>}
      <div className="ph-pagination"><button className="ph-outline" disabled={offset === 0 || busy} onClick={() => refresh(Math.max(0, offset - 20))}>Previous</button><button className="ph-outline" disabled={busy} onClick={() => refresh()}>Refresh listings</button><button className="ph-outline" disabled={!page?.has_next || busy} onClick={() => refresh(offset + 20)}>Next</button></div>
    </>}
  </section>;
}
