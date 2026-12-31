import { useState } from "react";
import { detailEntries, detailKeys, detailLabels } from "./property-details";
import { petsLabels } from "./rental-terms";
import { offerLabels, priceUnits, propertyPrice } from "./property-types";
import type { PropertyListing } from "./property-types";
import "./property-comparison.css";

export default function PropertyComparison({ items, onRemove, onClear }: {
  items: PropertyListing[]; onRemove: (id: number) => void; onClear: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;
  const type = items[0].offer_type;
  const unknown = "Not specified";
  const rows: [string, (p: PropertyListing) => string | number][] = [
    ["City", p => p.city],
    [type === "short_stay" ? "Base price / night" : `Price / ${priceUnits[type]}`, p => propertyPrice(p)],
    ["Area", p => `${p.area_sqm} m²`], ["Rooms", p => p.rooms === 0 ? "Studio" : p.rooms],
    ...detailKeys.map(key => [detailLabels[key], (p: PropertyListing) => detailEntries(p).find(([label]) => label === detailLabels[key])?.[1] ?? unknown] as [string, (p: PropertyListing) => string]),
  ];
  if (type === "long_term") rows.push(
    ["Deposit", p => p.deposit_cents == null ? unknown : propertyPrice({ ...p, price_cents: p.deposit_cents })],
    ["Estimated monthly bills", p => p.monthly_bills_cents == null ? unknown : propertyPrice({ ...p, price_cents: p.monthly_bills_cents })],
    ["Available from", p => p.available_from ?? unknown],
    ["Minimum lease (months)", p => p.minimum_rental_months ?? unknown],
    ["Pets", p => p.pets_policy ? petsLabels[p.pets_policy] : unknown],
  );
  if (type === "short_stay") rows.push(
    ["In-app booking", p => p.booking_enabled ? "Yes" : "No"],
    ["Max guests", p => p.max_guests ?? unknown],
    ["Minimum nights", p => p.minimum_nights ?? unknown],
    ["Preparation gap (days)", p => p.preparation_days ?? 0],
    ["Maximum nights", p => p.maximum_nights ?? unknown],
    ["Advance notice (days)", p => p.advance_notice_days ?? 1],
    ["Booking window (days ahead)", p => p.booking_window_days ?? 365],
    ["Check-in from", p => p.check_in_time ?? "By arrangement"],
    ["Check-out by", p => p.check_out_time ?? "By arrangement"],
  );
  return <section className="property-comparison" aria-label="Listing comparison">
    <h2>Listing comparison ({items.length}/3)</h2>
    <p>{offerLabels[type]} · {items[0].currency}. Selection persists during search; refreshing the page clears it.</p>
    <ul>{items.map(p => <li key={p.id}>{p.title} <button type="button" onClick={() => onRemove(p.id)} aria-label={`Remove from comparison: ${p.title}`}>Remove</button></li>)}</ul>
    <button type="button" disabled={items.length < 2} aria-expanded={expanded && items.length >= 2} aria-controls="property-comparison-table" onClick={() => setExpanded(value => !value)}>{expanded ? "Hide comparison" : "Show comparison"}</button>{" "}
    <button type="button" onClick={() => { setExpanded(false); onClear(); }}>Clear comparison</button>
    {items.length < 2 && <p>Add one more listing to compare.</p>}
    {expanded && items.length >= 2 && <div id="property-comparison-table">
      <p>Data reflects the time each listing was selected. Check current terms on the listing page.{type === "short_stay" && " Base nightly price is shown; verify seasonal pricing and availability for specific dates."}</p>
      <p>On smaller screens, scroll the table horizontally to view all listings.</p>
      <div className="comparison-scroll" role="region" aria-label="Comparison table, scroll horizontally" tabIndex={0}>
        <table><caption>Selected properties side by side</caption><thead><tr><th scope="col">Detail</th>{items.map(p => <th scope="col" key={p.id}><a href={`/properties/${p.id}`}>{p.title}</a></th>)}</tr></thead>
          <tbody>{rows.map(([label, read]) => <tr key={label}><th scope="row">{label}</th>{items.map(p => <td key={p.id}>{read(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>}
  </section>;
}
