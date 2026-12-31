import { useRef, useState } from "react";
import type { SeasonalRate } from "./seasonal-rates";
import "./seasonal-rates.css";

export default function SeasonalRateFields({ rates }: { rates: SeasonalRate[] }) {
  const [rows, setRows] = useState(() => rates.map((rate, key) => ({ ...rate, key })));
  const nextKey = useRef(rates.length);
  return <section className="seasonal-editor ph-form-wide" aria-label="Seasonal pricing">
    <h3>Seasonal nightly rates</h3>
    <p>Amounts are in the listing currency. Outside these periods, the base price applies. The end date is excluded; periods cannot overlap. Changes apply to new reservations.</p>
    {rows.map((row, index) => <fieldset className="seasonal-row" key={row.key}><legend>Period {index + 1}</legend>
      <label>Period name<input name="season_label" maxLength={80} defaultValue={row.label} placeholder="For example: summer season" /></label>
      <label>First night<input name="season_start" type="date" required defaultValue={row.start} /></label>
      <label>End date (excluded)<input name="season_end" type="date" required defaultValue={row.end} /></label>
      <label>Seasonal nightly rate<input name="season_price" type="number" min="0.01" max="10000000000" step="0.01" required defaultValue={row.price_cents ? row.price_cents / 100 : ""} /></label>
      <button type="button" className="ph-outline" onClick={() => setRows(current => current.filter(item => item.key !== row.key))} aria-label={`Remove period ${index + 1}`}>Remove period</button>
    </fieldset>)}
    <button type="button" className="ph-outline" disabled={rows.length >= 24} onClick={() => { const key = nextKey.current++; setRows(current => [...current, { key, start: "", end: "", price_cents: 0, label: "" }]); }}>Add seasonal period</button>
    <small>Up to 24 periods per listing. Save the listing to apply changes.</small>
  </section>;
}
