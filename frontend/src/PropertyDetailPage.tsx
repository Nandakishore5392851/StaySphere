import { useEffect, useRef, useState } from "react";
import { parseStayDates } from "./stay-types";
import { api, ApiError } from "./api";
import PropertyGallery from "./PropertyGallery";
import PropertyActions from "./PropertyActions";
import PropertyFacts from "./PropertyFacts";
import SavePropertyButton from "./SavePropertyButton";
import PropertyReportForm from "./PropertyReportForm";
import { offerLabels, priceUnits, propertyPrice } from "./property-types";
import { usePageMetadata } from "./page-metadata";
import type { PropertyListing } from "./property-types";
import "./property-home.css";
import "./property-refresh.css";
import "./property-detail.css";

export default function PropertyDetailPage({ id }: { id: string }) {
  const [property, setProperty] = useState<PropertyListing | null>(null);
  const [error, setError] = useState<"missing" | "network" | null>(null);
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [saveRetry, setSaveRetry] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [sharing, setSharing] = useState(false);
  const manualLink = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (copyError) manualLink.current?.focus();
  }, [copyError]);
  const stayDates = parseStayDates(new URLSearchParams(window.location.search));
  const validId = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
  const url = `${window.location.origin}/properties/${id}`;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    api.property(Number(id), controller.signal).then(listing => {
      if (controller.signal.aborted) return;
      setProperty(listing);
      if (!localStorage.getItem("staysphere_token")) setSaved(false);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof ApiError && err.status === 404 ? "missing" : "network");
    });
    return () => controller.abort();
  }, [id, retry, validId]);

  useEffect(() => {
    if (!property) return;
    const controller = new AbortController();
    if (!localStorage.getItem("staysphere_token")) return;
    api.savedPropertyIds([property.id], controller.signal).then(result => {
      if (!controller.signal.aborted) setSaved(result.property_ids.includes(property.id));
    }).catch(() => {
      if (!controller.signal.aborted) setSaveError(true);
    });
    return () => controller.abort();
  }, [property, saveRetry]);

  function retrySavedStatus() {
    setSaveError(false); setSaved(localStorage.getItem("staysphere_token") ? null : false); setSaveRetry(value => value + 1);
  }

  usePageMetadata({
    title: property ? `${property.title} | StaySphere` : !validId || error === "missing" ? "Listing unavailable | StaySphere" : error ? "Listing not loaded | StaySphere" : "Listing | StaySphere",
    description: property
      ? `${offerLabels[property.offer_type]} · ${property.city} · ${property.area_sqm} m². View property details and contact the owner on StaySphere.`
      : "Public property listing preview on StaySphere.",
  });

  function reload() { setProperty(null); setError(null); setSaved(null); setSaveError(false); setRetry(value => value + 1); }
  function showManualLink() { setCopyError(true); manualLink.current?.focus(); }
  async function copyLink() {
    setCopied(false); setCopyError(false);
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { showManualLink(); }
  }

  async function shareListing() {
    if (!property || sharing) return;
    setSharing(true); setCopied(false); setCopyError(false);
    try {
      await navigator.share({ title: property.title, text: `${offerLabels[property.offer_type]} · ${property.city}`, url });
    } catch (error) {
      // Closing the system share sheet is an ordinary cancellation.
      if (!(typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")) showManualLink();
    } finally { setSharing(false); }
  }

  return <div className="property-home property-detail-page">
    <header className="ph-header"><a className="ph-brand" href="/">staysphere.</a><nav aria-label="Listing navigation"><a href="/saved">Saved listings</a><a href="/account">My account</a></nav></header>
    <main id="main-content" tabIndex={-1}>
      <a className="ph-text-link" href="/">← All listings</a>
      {!validId || error === "missing" ? <section className="ph-empty"><h1>Listing unavailable.</h1><p>It may have been withdrawn or the link is invalid.</p></section> : error ? <section className="ph-empty" role="alert"><h1>Listing could not be loaded right now.</h1><button className="ph-outline" onClick={reload}>Try again</button></section> : !property ? <p role="status">Loading listing…</p> : <>
        <div className="property-detail-heading"><p className="ph-eyebrow">{offerLabels[property.offer_type]} · {property.city}</p><h1>{property.title}</h1><p>{property.area_sqm} m² · {property.rooms === 0 ? "Studio" : `Rooms: ${property.rooms}`}</p></div>
        <div className="property-detail-layout">
          <section aria-label="Description and photos">
            {property.photos?.length ? <PropertyGallery photos={property.photos} title={property.title} /> : <div className="property-detail-no-photo">No photos have been added yet.</div>}
            <h2>About this property</h2><p className="ph-description">{property.description}</p>
            <PropertyFacts property={property} />
          </section>
          <aside className="property-detail-actions" aria-label="Price and contact">
            <p className="property-detail-price"><strong>{propertyPrice(property)}</strong> / {priceUnits[property.offer_type]}{!!property.seasonal_rates?.length && <small> · Base price</small>}</p>
            <SavePropertyButton propertyId={property.id} title={property.title} saved={saved} onChange={setSaved} />
            {saveError && <p role="alert">Saved status could not be loaded. <button onClick={retrySavedStatus}>Try again</button></p>}
            <div className="property-share">{typeof navigator.share === "function" && <button className="ph-outline" disabled={sharing} onClick={() => void shareListing()}>Share listing</button>}<button className="ph-outline" disabled={sharing} onClick={() => void copyLink()}>Copy listing link</button>{copied && <p role="status">Link copied.</p>}{copyError && <><p id="share-recovery-help" role="alert">Sharing failed. The link is selected for manual copying.</p><label>Copy address manually<input ref={manualLink} aria-describedby="share-recovery-help" readOnly value={url} onFocus={event => event.target.select()} /></label></>}</div>
            <PropertyActions property={property} stayDates={stayDates} />
            <PropertyReportForm key={property.id} propertyId={property.id} />
          </aside>
        </div>
      </>}
    </main>
  </div>;
}
