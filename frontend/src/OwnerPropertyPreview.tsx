import SeasonalRateSummary from "./SeasonalRateSummary";
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyListing, PropertyPhoto } from "./property-types";
import { offerLabels, priceUnits, propertyPrice } from "./property-types";
import { OwnerPhoto } from "./PropertyPhotoManager";
import PropertyFacts from "./PropertyFacts";
import RentalTermsDisplay from "./RentalTermsDisplay";
import StayTimes from "./StayTimes";
import "./property-home.css";
import "./property-detail.css";
import "./rentals.css";

export default function OwnerPropertyPreview({ id }: { id: string }) {
  const valid = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
  const [property, setProperty] = useState<PropertyListing | null>(null);
  const [photos, setPhotos] = useState<PropertyPhoto[] | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    api.ownerProperty(Number(id), controller.signal).then(listing => {
      if (controller.signal.aborted) return;
      setProperty(listing);
      api.ownerPhotos(listing.id).then(items => { if (!controller.signal.aborted) setPhotos(items); })
        .catch(() => { if (!controller.signal.aborted) setPhotoError(true); });
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof ApiError && [401, 403, 404].includes(err.status) ? "Sign in as the owner of this listing. The listing may be unavailable." : "Preview could not be loaded. Please try again.");
    });
    return () => controller.abort();
  }, [id, valid, version]);
  function reload() { setError(""); setPhotoError(false); setPhotos(null); setProperty(null); setVersion(value => value + 1); }
  return <div className="property-home property-detail-page"><main id="main-content" tabIndex={-1}>
    <a href="/owner" className="ph-text-link">← Back to your listings</a>
    <section className="rental-terms" aria-label="Private preview"><h2>Private listing preview</h2><p>Showing saved data. Return to the owner panel to make changes. This preview does not publish the listing or accept reservations or inquiries.</p></section>
    {!valid ? <p role="alert">Invalid listing link.</p> : error ? <div role="alert"><p>{error}</p><a href="/account">Sign in</a> <button className="ph-outline" onClick={reload}>Try again</button></div> : !property ? <p role="status">Loading preview…</p> : <>
      <div className="property-detail-heading"><p>{property.is_published ? "Published listing" : "Draft — not publicly listed"} · {offerLabels[property.offer_type]}</p><h1>{property.title}</h1><p>{property.city} · {property.area_sqm} m² · Rooms: {property.rooms}</p></div>
      <div className="property-detail-layout"><section aria-label="Description and photos">
        {photoError ? <p role="alert">Photos could not be loaded. <button onClick={reload}>Refresh preview</button></p> : photos === null ? <p role="status">Loading photos…</p> : photos.length ? <div className="owner-preview-photos">{photos.map(photo => <figure key={photo.id}><OwnerPhoto photo={photo} /><figcaption>{photo.position === 0 ? "Cover photo" : `Photo ${photo.position + 1}`}</figcaption></figure>)}</div> : <p>No photos have been added yet.</p>}
        <h2>About this property</h2><p className="ph-description">{property.description}</p><PropertyFacts property={property} />
      </section><aside className="property-detail-actions" aria-label="Price and terms">
        <p className="property-detail-price"><strong>{propertyPrice(property)}</strong> / {priceUnits[property.offer_type]}</p>
        <p>Public contact: {property.contact_email}</p>
        {property.offer_type === "long_term" && <RentalTermsDisplay terms={property} currency={property.currency} />}
        {property.offer_type === "short_stay" && <><p>{property.booking_enabled ? "Bookings enabled" : "Bookings disabled"}</p><p>Up to {property.max_guests ?? 2} guests · {property.minimum_nights ?? 1}–{property.maximum_nights ?? 90} nights</p><p>Advance notice: {property.advance_notice_days ?? 1} days. Booking window: {property.booking_window_days ?? 365} days ahead.</p><p>Configured preparation gap: {property.preparation_days ?? 0} days. For the same venue, the longest gap among booking-enabled listings applies.</p><StayTimes {...property} /><SeasonalRateSummary rates={property.seasonal_rates} currency={property.currency} /></>}
      </aside></div>
    </>}
  </main></div>;
}
