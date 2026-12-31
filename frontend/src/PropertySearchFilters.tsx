import { useState } from "react";
import type { OfferType, PropertySearchFilters as Filters } from "./property-types";
import { priceUnits } from "./property-types";
import { parseStayDates } from "./stay-types";
import "./property-search.css";
import PropertyDetailFields from "./PropertyDetailFields";
import { readDetails } from "./property-details";

export default function PropertySearchFilters({ offer, value, onApply }: {
  offer: OfferType | ""; value: Filters; onApply: (filters: Filters) => void;
}) {
  const [minPrice, setMinPrice] = useState(value.min_price_cents === undefined ? "" : String(value.min_price_cents / 100));
  const [maxPrice, setMaxPrice] = useState(value.max_price_cents === undefined ? "" : String(value.max_price_cents / 100));
  const [minArea, setMinArea] = useState(String(value.min_area_sqm ?? ""));
  const [maxArea, setMaxArea] = useState(String(value.max_area_sqm ?? ""));
  const [rooms, setRooms] = useState(String(value.rooms ?? ""));
  const [currency, setCurrency] = useState<"EUR" | "GBP" | "USD">(value.currency ?? "EUR");
  const [sort, setSort] = useState<Filters["sort"]>(value.sort ?? "newest");
  const [error, setError] = useState("");
  const [arrival, setArrival] = useState(value.check_in ?? "");
  const [departure, setDeparture] = useState(value.check_out ?? "");
  const [guests, setGuests] = useState(String(value.guests ?? ""));

  return <details className="ph-filter-panel">
    <summary>Advanced filters & sorting</summary>
    <form aria-label="Advanced search" onSubmit={event => {
      event.preventDefault();
      if ((minPrice !== "" && maxPrice !== "" && Number(minPrice) > Number(maxPrice)) ||
        (minArea !== "" && maxArea !== "" && Number(minArea) > Number(maxArea))) {
        setError("Minimum value cannot be greater than maximum."); return;
      }
      setError("");
      const filters: Filters = { sort };
      Object.assign(filters, Object.fromEntries(Object.entries(readDetails(new FormData(event.currentTarget))).filter(([, value]) => value !== null)));
      if (offer === "short_stay" && (arrival || departure || guests)) {
        const dates = parseStayDates(new URLSearchParams({ check_in: arrival, check_out: departure, guests }));
        if (!dates) { setError("Enter check-in, check-out, and number of guests. A stay can last from 1 to 90 nights."); return; }
        Object.assign(filters, dates);
      }
      if (minArea !== "") filters.min_area_sqm = Number(minArea);
      if (maxArea !== "") filters.max_area_sqm = Number(maxArea);
      if (rooms !== "") filters.rooms = Number(rooms);
      if (offer && (minPrice !== "" || maxPrice !== "" || sort?.startsWith("price_"))) {
        filters.currency = currency;
        if (minPrice !== "") filters.min_price_cents = Math.round(Number(minPrice) * 100);
        if (maxPrice !== "") filters.max_price_cents = Math.round(Number(maxPrice) * 100);
      }
      onApply(filters);
    }}>
      <PropertyDetailFields value={value} search />
      {offer === "short_stay" && <>
        <p className="ph-filter-help">Find an available apartment for your stay. We show accommodations with booking enabled; availability is re-checked upon confirmation.</p>
        <label>Check-in date<input type="date" value={arrival} onChange={e => setArrival(e.target.value)} /></label>
        <label>Check-out date<input type="date" value={departure} onChange={e => setDeparture(e.target.value)} /></label>
        <label>Guests in search<input type="number" min="1" max="100" step="1" value={guests} onChange={e => setGuests(e.target.value)} /></label>
      </>}
      {offer === "short_stay" && <p className="ph-filter-help">With dates: price filter applies to average per night, cards show total stay. Without dates: base price outside seasonal periods.</p>}
      <p className="ph-filter-help">{offer ? `Price per unit: ${priceUnits[offer]}.` : "To filter by price, select an offer type above first."}</p>
      <label>Min price<input type="number" min="0" max="10000000000" step="0.01" disabled={!offer} value={minPrice} onChange={e => setMinPrice(e.target.value)} /></label>
      <label>Max price<input type="number" min="0" max="10000000000" step="0.01" disabled={!offer} value={maxPrice} onChange={e => setMaxPrice(e.target.value)} /></label>
      <label>Currency<select disabled={!offer} value={currency} onChange={e => setCurrency(e.target.value as typeof currency)}><option>EUR</option><option>GBP</option><option>USD</option></select></label>
      <label>Min area (m²)<input type="number" min="1" max="100000" step="1" value={minArea} onChange={e => setMinArea(e.target.value)} /></label>
      <label>Max area (m²)<input type="number" min="1" max="100000" step="1" value={maxArea} onChange={e => setMaxArea(e.target.value)} /></label>
      <label>Rooms<input type="number" min="0" max="100" step="1" value={rooms} onChange={e => setRooms(e.target.value)} /><small>Exact count; 0 = studio.</small></label>
      <label>Sort by<select value={sort} onChange={e => setSort(e.target.value as Filters["sort"])}><option value="newest">Newest listings</option><option value="price_asc" disabled={!offer}>Price: low to high</option><option value="price_desc" disabled={!offer}>Price: high to low</option><option value="area_desc">Largest area</option></select></label>
      {error && <p role="alert" className="ph-filter-help">{error}</p>}
      <button type="submit" className="ph-primary">Apply filters</button>
    </form>
  </details>;
}
