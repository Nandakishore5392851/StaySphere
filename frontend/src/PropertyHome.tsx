import PropertyComparison from "./PropertyComparison";
import { comparisonRestriction } from "./property-comparison";
import type { PropertyListing } from "./property-types";
import PropertyShortcuts from "./PropertyShortcuts";
import { detailEntries, detailKeys } from "./property-details";
import { lazy, Suspense, useEffect, useState } from "react";
import type { MapBounds } from "./PropertyMap";
import { propertySearchPath, readPropertySearch } from "./property-search-url";
import type { PropertySearchState } from "./property-search-url";
import ShareSearchButton from "./ShareSearchButton";
import SavedSearches from "./SavedSearches";
import { api } from "./api";
import PropertySearchFilters from "./PropertySearchFilters";
import PropertyCard from "./PropertyCard";
import SavePropertyButton from "./SavePropertyButton";
import { offerLabels } from "./property-types";
import type { OfferType, PropertyPage, PropertySearchFilters as Filters } from "./property-types";
import "./property-home.css";
import "./property-refresh.css";

const emptyPage: PropertyPage = { items: [], total: 0, limit: 12, offset: 0, has_next: false };
const PropertyMap = lazy(() => import("./PropertyMap"));

export default function PropertyHome() {
  const [compared, setCompared] = useState<PropertyListing[]>([]);
  const [comparisonError, setComparisonError] = useState("");
  function toggleComparison(property: PropertyListing) {
    const error = comparisonRestriction(compared, property);
    setComparisonError(error);
    if (!error) setCompared(items => items.some(item => item.id === property.id) ? items.filter(item => item.id !== property.id) : [...items, property]);
  }
  const [initial] = useState(() => readPropertySearch(window.location.search));
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const [showMap, setShowMap] = useState(false);
  const [filterReset, setFilterReset] = useState(0);
  const hasFilters = Object.entries(filters).some(([key, value]) => value !== undefined && !(key === "sort" && value === "newest"));
  const filterSummary = [
    filters.map_south !== undefined ? "Selected map area" : filters.map_only ? "Listings with map location" : "",
    ...detailEntries(filters).map(([label, value]) => `${label}: ${value}`),
    filters.check_in ? `${filters.check_in} / ${filters.check_out} (${filters.guests})` : "",
    filters.min_price_cents !== undefined ? `Price from ${filters.min_price_cents / 100} ${filters.currency}` : "",
    filters.max_price_cents !== undefined ? `Price to ${filters.max_price_cents / 100} ${filters.currency}` : "",
    filters.min_area_sqm !== undefined ? `From ${filters.min_area_sqm} m²` : "",
    filters.max_area_sqm !== undefined ? `Up to ${filters.max_area_sqm} m²` : "",
    filters.rooms !== undefined ? (filters.rooms === 0 ? "Studio" : `Rooms: ${filters.rooms}`) : "",
    filters.sort === "price_asc" ? `Price ascending (${filters.currency})` : filters.sort === "price_desc" ? `Price descending (${filters.currency})` : filters.sort === "area_desc" ? "Largest area" : "",
  ].filter(Boolean).join(" · ");
  const [offer, setOffer] = useState<OfferType | "">(initial.offer);
  const [location, setLocation] = useState(initial.city);
  const [query, setQuery] = useState(initial.city);
  const [offset, setOffset] = useState(initial.offset);
  const [page, setPage] = useState<PropertyPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [favoriteIds, setFavoriteIds] = useState<Set<number> | null>(null);
  const [favoritesError, setFavoritesError] = useState(false);
  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFeedback, setAiFeedback] = useState("");
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.properties(query, offer, offset, controller.signal, filters).then(async result => {
      if (controller.signal.aborted) return;
      setPage(result); setError(false); setLoading(false); setFavoriteIds(null); setFavoritesError(false);
      if (!localStorage.getItem("staysphere_token") || result.items.length === 0) { setFavoriteIds(new Set()); return; }
      try {
        const saved = await api.savedPropertyIds(result.items.map(property => property.id), controller.signal);
        if (!controller.signal.aborted) setFavoriteIds(new Set(saved.property_ids));
      } catch {
        if (!controller.signal.aborted) setFavoritesError(true);
      }
    }).catch(() => {
      if (!controller.signal.aborted) { setError(true); setLoading(false); }
    });
    return () => controller.abort();
  }, [query, offer, offset, retry, filters]);

  useEffect(() => {
    window.history.replaceState(window.history.state, "", propertySearchPath(initial) + window.location.hash);
    function restore() {
      const next = readPropertySearch(window.location.search);
      setLocation(next.city); setQuery(next.city); setOffer(next.offer);
      setFilters(next.filters); setOffset(next.offset); setFilterReset(value => value + 1);
      setLoading(true); setError(false); setRetry(value => value + 1);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [initial]);

  function apply(next: PropertySearchState) {
    const path = propertySearchPath(next);
    if (path !== window.location.pathname + window.location.search) {
      window.history.pushState(window.history.state, "", path + window.location.hash);
    }
    setLocation(next.city); setQuery(next.city); setOffer(next.offer);
    setFilters(next.filters); setOffset(next.offset);
    setLoading(true); setError(false); setRetry(value => value + 1);
  }

  function search(city: string, type: OfferType | "" = offer, nextFilters = filters) {
    if (type !== offer) {
      nextFilters = { ...mapFilters(filters), ...Object.fromEntries(detailKeys.map(key => [key, filters[key]])), min_area_sqm: filters.min_area_sqm, max_area_sqm: filters.max_area_sqm, rooms: filters.rooms, sort: filters.sort === "area_desc" ? "area_desc" : "newest" };
      setFilterReset(value => value + 1);
    }
    apply({ city: city.trim(), offer: type, offset: 0, filters: nextFilters });
  }

  function clearFilters() {
    apply({ city: "", offer: "", offset: 0, filters: {} }); setFilterReset(value => value + 1);
    setAiFeedback(""); setAiError("");
  }

  async function runAiSearch() {
    const trimmed = aiQuery.trim();
    if (trimmed.length < 3) {
      setAiError("Enter at least 3 characters for Smart Search.");
      return;
    }
    setAiLoading(true); setAiError(""); setAiFeedback("");
    try {
      const result = await api.aiParsePropertySearch(trimmed);
      const parsed = result.filters;
      const nextFilters: Filters = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (value === null || value === undefined) continue;
        if (["city", "offer_type", "limit", "offset", "map_only"].includes(key)) continue;
        if (key === "sort" && value === "newest") continue;
        Object.assign(nextFilters, { [key]: value });
      }
      setFilterReset(value => value + 1);
      apply({
        city: (parsed.city ?? "").trim(),
        offer: (parsed.offer_type ?? "") as OfferType | "",
        offset: 0,
        filters: nextFilters,
      });
      setAiFeedback(result.applied_summary);
      document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Smart Search is currently unavailable.");
    } finally {
      setAiLoading(false);
    }
  }
  const searchPath = propertySearchPath({ city: query, offer, offset, filters });
  function mapFilters(value: Filters) { return { map_only: value.map_only, map_south: value.map_south, map_north: value.map_north, map_west: value.map_west, map_east: value.map_east }; }
  function clearMap() {
    const next = { ...filters }; for (const key of ["map_only", "map_south", "map_north", "map_west", "map_east"] as const) delete next[key];
    search(query, offer, next);
  }

  return <div className="property-home">
    <header className="ph-header">
      <a className="ph-brand" href="/" aria-label="StaySphere home"><span>⌂</span> staysphere<span className="ph-brand-dot">.</span></a>
      <nav aria-label="Main navigation"><a href="#listings">Find a property</a><a href="/saved">Saved listings</a><a href="/stays">My stays</a><a href="/rentals">Rental inquiries</a><a href="/sales">Purchase inquiries</a><a href="/account">My account</a></nav>
      <a className="ph-outline" href="/owner-access">List a property ↗</a>
    </header>
    <nav className="ph-mobile-nav" aria-label="Mobile navigation"><a href="#listings">Listings</a><a href="/saved">Saved</a><a href="/stays">Stays</a><a href="/rentals">Rentals</a><a href="/sales">Sales</a><a href="/account">My account ↗</a></nav>
    <main id="main-content" tabIndex={-1}>
      <section className="ph-hero">
        <div className="ph-hero-copy"><p className="ph-eyebrow"><span className="ph-live-dot" /> YOUR PLACE. YOUR PACE.</p><h1>Somewhere waiting is<br />your <em>new view.</em></h1><p>For a few days, a new chapter, or a lifetime.<br />Find a space where you want to be.</p><a href="#listings" className="ph-text-link">Find your place <span>↗</span></a><div className="ph-hero-note"><span aria-hidden="true">⌂</span><p>One address for your plans.<small>Stays · Long-term rental · New home</small></p></div></div>
        <div className="ph-hero-art" role="img" aria-label="Illustration of a sunny house among green hills"><div className="ph-sun" /><div className="ph-hill ph-hill-back" /><div className="ph-hill" /><div className="ph-house"><div className="ph-window" /><div className="ph-door" /></div><span className="ph-art-caption">Less routine. More of your world.</span></div>
      </section>
      <section className="ph-search" aria-label="Property search">
        <div className="ph-tabs">
          <button type="button" aria-pressed={offer === ""} className={!offer ? "is-active" : ""} onClick={() => search(query, "")}>All properties</button>
          {(Object.keys(offerLabels) as OfferType[]).map(type => <button key={type} type="button" aria-pressed={offer === type} className={offer === type ? "is-active" : ""} onClick={() => search(query, type)}>{offerLabels[type]}</button>)}
        </div>
        <form onSubmit={e => { e.preventDefault(); search(location); document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" }); }}>
          <label>WHERE DO YOU WANT TO BE?<input value={location} maxLength={100} onChange={e => setLocation(e.target.value)} placeholder="City or destination" /></label>
          <div className="ph-search-hint">From city addresses to quiet shores.<br /><span>Find a place to suit your taste.</span></div>
          <button className="ph-primary" type="submit">Search listings <span>↗</span></button>
        </form>
        <form className="ph-ai-search" aria-label="Smart Search" onSubmit={e => { e.preventDefault(); void runAiSearch(); }}>
          <label>SMART SEARCH (AI)<input value={aiQuery} maxLength={300} onChange={e => setAiQuery(e.target.value)} placeholder="e.g. 2-room apartment in Riverton for rent under 700 EUR with parking" /></label>
          <button className="ph-outline" type="submit" disabled={aiLoading}>{aiLoading ? "Searching…" : "Smart Search"}</button>
        </form>
        {aiFeedback && <p className="ph-demo" role="status">{aiFeedback}</p>}
        {aiError && <p role="alert">{aiError}</p>}
        <PropertySearchFilters key={`${offer}-${filterReset}`} offer={offer} value={filters} onApply={next => search(location, offer, { ...next, ...mapFilters(filters) })} />
      </section>
      <ShareSearchButton key={searchPath} path={searchPath} />
      <SavedSearches path={searchPath} />
      <section className="ph-listings" id="listings" aria-busy={loading}>
        <div className="ph-section-heading"><div><p className="ph-eyebrow">SPACES FOR YOUR PLANS</p><h2>A place that fits you.</h2></div><a href="/owner-access" className="ph-outline">Add your property</a></div>
        <PropertyComparison items={compared} onRemove={id => { setCompared(items => items.filter(item => item.id !== id)); setComparisonError(""); }} onClear={() => { setCompared([]); setComparisonError(""); }} />
        {comparisonError && <p role="alert">{comparisonError}</p>}
        <div className="property-map-actions">
          <button className="ph-outline" type="button" aria-expanded={showMap} onClick={() => { setShowMap(!showMap); if (!showMap && !filters.map_only && filters.map_south === undefined) search(query, offer, { ...filters, map_only: true }); }}>{showMap ? "Hide map" : "Show map"}</button>
          {(filters.map_only || filters.map_south !== undefined) && <button className="ph-outline" type="button" onClick={clearMap}>Clear map bounds</button>}
          <small>The map uses OpenStreetMap and shows only listings whose owners enabled an approximate location.</small>
        </div>
        {showMap && <Suspense fallback={<p role="status">Loading map…</p>}><PropertyMap stayDates={filters.check_in && filters.check_out && filters.guests ? { check_in: filters.check_in, check_out: filters.check_out, guests: filters.guests } : undefined} items={loading || error ? [] : page.items} busy={loading} bounds={filters.map_south !== undefined ? mapFilters(filters) as MapBounds : undefined} onSearch={bounds => search(query, offer, { ...filters, ...bounds, map_only: true })} /></Suspense>}
        {(query || offer || hasFilters) && <div className="ph-active-filters" aria-label="Active filters">{query && <button onClick={() => search("", offer)} aria-label={`Remove location ${query}`}>⌖ {query} <span>×</span></button>}{offer && <button onClick={() => search(query, "")} aria-label="Remove offer type">{offerLabels[offer]} <span>×</span></button>}{hasFilters && <span>{filterSummary}</span>}<button className="ph-clear-filters" onClick={clearFilters}>Clear filters</button></div>}
        {loading ? <><p role="status" className="ph-demo">Loading listings…</p><div className="ph-grid" aria-hidden="true">{[0, 1, 2].map(item => <div className="ph-skeleton" key={item}><div /><span /><span /><span /></div>)}</div></> : error ? <div className="ph-empty" role="alert"><span className="ph-empty-icon" aria-hidden="true">↻</span><h3>Listings are currently unavailable.</h3><p>Please try again in a few moments.</p><button className="ph-outline" onClick={() => search(query)}>Try again</button></div> : <>
          <p className="ph-demo" role="status">Listings found: {page.total}{query ? ` · ${query}` : ""}</p>
          {favoritesError && <div className="property-save-error" role="alert">Could not load saved listings status. <button className="ph-outline" onClick={() => search(query)}>Try again</button><a href="/account">Check sign-in</a></div>}
          <div className="ph-grid">{page.items.map(p => <PropertyCard key={`${p.id}-${filters.check_in}-${filters.check_out}-${filters.guests}`} property={p} stayDates={filters.check_in && filters.check_out && filters.guests ? { check_in: filters.check_in, check_out: filters.check_out, guests: filters.guests } : undefined} saveAction={<><button className="compare-toggle" type="button" aria-pressed={compared.some(item => item.id === p.id)} aria-label={`Compare: ${p.title}`} onClick={() => toggleComparison(p)}>Compare</button><SavePropertyButton propertyId={p.id} title={p.title} saved={favoriteIds === null ? null : favoriteIds.has(p.id)} onChange={saved => setFavoriteIds(current => { const next = new Set(current); if (saved) next.add(p.id); else next.delete(p.id); return next; })} /></>} />)}</div>
          {page.items.length === 0 && <div className="ph-empty"><span className="ph-empty-icon" aria-hidden="true">⌂</span><h3>No listings match this selection.</h3><p>{query || offer || hasFilters ? "Try another destination or remove filters to broaden your search." : "Listings are just starting to grow. Your property can be the first."}</p>{query || offer || hasFilters ? <button className="ph-outline" onClick={clearFilters}>Show all listings</button> : <a className="ph-primary" href="/owner-access">Publish first listing ↗</a>}</div>}
          {(offset > 0 || page.has_next) && <nav className="ph-pagination" aria-label="Listing pages"><button className="ph-outline" disabled={offset === 0} onClick={() => { apply({ city: query, offer, filters, offset: Math.max(0, offset - 12) }); }}>Previous</button><span>Page {Math.floor(offset / 12) + 1}</span><button className="ph-outline" disabled={!page.has_next} onClick={() => { apply({ city: query, offer, filters, offset: offset + 12 }); }}>Next</button></nav>}
        </>}
      </section>
      <PropertyShortcuts />
      <section className="ph-destinations" id="destinations"><div><p className="ph-eyebrow">CHANGE YOUR SURROUNDINGS</p><h2>Where does your next plan lead?</h2><p>City rhythm, mountain quiet, or days by the sea.</p></div><div className="ph-destination-links">{["Riverton", "Northport", "Pine Ridge", "Seabright"].map(city => <a href="#listings" key={city} onClick={() => search(city, "")}>{city}<span>↗</span></a>)}</div></section>
      <section className="ph-owner-invite"><div><p className="ph-eyebrow">HAVE A SPACE FOR SOMEONE'S PLANS?</p><h2>Every home has its story.<br />Share yours.</h2><p>Showcase your property, set your price, and connect with future guests or buyers.</p></div><a href="/owner-access" className="ph-primary">Create your listing <span>↗</span></a></section>
    </main>
    <footer className="ph-footer"><span className="ph-brand">staysphere.</span><p>A place to rest. A space to live.</p><a href="/help">How does StaySphere work?</a><a href="/booking">Legacy reservation system ↗</a></footer>
  </div>;
}
