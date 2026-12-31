import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import type { PropertyPage } from "./property-types";
import PropertyCard from "./PropertyCard";
import SavePropertyButton from "./SavePropertyButton";
import "./property-home.css";
import "./property-refresh.css";
import "./saved-properties.css";

function sessionSnapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribeSession(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("focus", callback);
  };
}
export default function SavedPropertiesPage() {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot);
  return <SavedContent key={session} session={session} />;
}
function SavedContent({ session }: { session: string }) {
  const [page, setPage] = useState<PropertyPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [login, setLogin] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!loading && restoreFocus.current) {
      heading.current?.focus();
      restoreFocus.current = false;
    }
  }, [loading]);
  useEffect(() => {
    const controller = new AbortController();
    api.savedProperties(offset, controller.signal).then(result => {
      if (controller.signal.aborted || sessionSnapshot() !== session) return;
      // Listings can be withdrawn or removed on another device between pages.
      if (result.items.length === 0 && offset > 0) {
        setOffset(Math.min(offset - 12, Math.max(0, Math.floor((result.total - 1) / 12) * 12)));
        return;
      }
      setPage(result); setLoading(false);
    }).catch(err => {
      if (!controller.signal.aborted && sessionSnapshot() === session) {
        const unauthorized = err instanceof ApiError && err.status === 401;
        setLogin(unauthorized); setLoading(false);
        setError(unauthorized ? "Sign in to view your saved listings." : "Saved listings could not be loaded. Please try again.");
      }
    });
    return () => controller.abort();
  }, [offset, version, session]);
  function reload(nextOffset = offset) { restoreFocus.current = true; setLoading(true); setError(""); setLogin(false); setOffset(nextOffset); setVersion(value => value + 1); }
  return <div className="property-home saved-properties-page">
    <header className="ph-header"><a href="/" className="ph-brand">staysphere.</a><a className="ph-outline" href="/account">My account</a></header>
    <main id="main-content" tabIndex={-1}>
      <div className="saved-properties-heading"><p className="ph-eyebrow">YOUR SELECTION</p><h1 ref={heading} tabIndex={-1}>Saved listings</h1><p>Apartments you want to revisit — for stays, rentals, or a new home.</p><a href="/">Explore more properties ↗</a></div>
      <p className="saved-properties-note">Showing currently published listings and current prices. Saving a listing does not reserve the property.</p>
      <button className="ph-outline" disabled={loading} onClick={() => reload()}>Refresh listings</button>
      {loading ? <p role="status">Loading saved listings…</p> : error ? <div className="ph-empty" role="alert"><p>{error}</p>{login && <a className="ph-outline" href="/account">Sign in</a>}<button className="ph-outline" onClick={() => reload()}>Try again</button></div> : page && <>
        <p role="status">Saved listings: {page.total}</p>
        {page.items.length === 0 ? <div className="ph-empty"><h2>No saved listings to display yet.</h2><p>Select “Save listing” on a property you like. Withdrawn listings remain hidden until the owner republishes them.</p><a className="ph-primary" href="/">Explore listings</a></div> : <div className="ph-grid">{page.items.map(property => <PropertyCard key={property.id} property={property} saveAction={<SavePropertyButton propertyId={property.id} title={property.title} saved onChange={() => reload(page.items.length === 1 && offset > 0 ? Math.max(0, offset - 12) : offset)} />} />)}</div>}
        {(offset > 0 || page.has_next) && <nav className="ph-pagination" aria-label="Saved listing pages"><button className="ph-outline" disabled={offset === 0} onClick={() => reload(Math.max(0, offset - 12))}>Previous</button><span>Page {Math.floor(offset / 12) + 1}</span><button className="ph-outline" disabled={!page.has_next} onClick={() => reload(offset + 12)}>Next</button></nav>}
      </>}
    </main>
  </div>;
}
