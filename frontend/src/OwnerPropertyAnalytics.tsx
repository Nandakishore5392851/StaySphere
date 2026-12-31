import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyAnalytics } from "./property-analytics-types";
import { stayMoney } from "./stay-types";
import "./property-home.css";
import "./stays.css";
import "./property-analytics.css";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const metrics = { views: "Detail views", reservations: "Confirmed reservations", nights: "Nights", cancelled: "Cancelled reservations" };
function money(values: Record<string, number>) { return Object.entries(values).sort(([a], [b]) => a.localeCompare(b)).map(([currency, cents]) => stayMoney(cents, currency)).join(" · ") || "—"; }

export default function OwnerPropertyAnalytics() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [yearInput, setYearInput] = useState(String(year));
  const [propertyId, setPropertyId] = useState<number | undefined>();
  const [data, setData] = useState<PropertyAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [metric, setMetric] = useState<keyof typeof metrics>("reservations");
  useEffect(() => {
    const controller = new AbortController();
    api.propertyAnalytics(year, propertyId, controller.signal).then(result => { if (!controller.signal.aborted) { setData(result); setLoading(false); } }).catch(err => { if (!controller.signal.aborted) { setLoading(false); setError(err instanceof ApiError && [401, 403].includes(err.status) ? "Sign in as an owner to view your listing analytics." : "Analytics could not be loaded. Please try again."); } });
    return () => controller.abort();
  }, [year, propertyId, version]);
  function refresh() { setLoading(true); setError(""); setVersion(value => value + 1); }
  const totals = { views: 0, reservations: 0, nights: 0, cancelled: 0 };
  const values: Record<string, number> = {};
  for (const month of data?.months ?? []) {
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += month[key];
    for (const [currency, cents] of Object.entries(month.booked_value_cents)) values[currency] = (values[currency] ?? 0) + cents;
  }
  const maximum = Math.max(1, ...(data?.months.map(month => month[metric]) ?? []));
  return <div className="stay-page analytics-page"><header><a className="ph-brand" href="/">staysphere.</a><a href="/owner">Owner panel ↗</a></header><main id="main-content" tabIndex={-1}>
    <p className="ph-eyebrow">YOUR LISTINGS</p><h1>Property analytics</h1><p>Listing views and monthly overview of short-stay reservations.</p>
    <nav className="stay-page-nav"><a href="/owner/stays">Property reservations</a><a href="/owner/rentals">Rental inquiries</a></nav>
    <form className="analytics-filters" onSubmit={event => { event.preventDefault(); setYear(Number(yearInput)); refresh(); }}>
      <label>Year<input type="number" min={2000} max={2100} required value={yearInput} onChange={event => setYearInput(event.target.value)} /></label>
      <label>Listing<select value={propertyId ?? ""} onChange={event => { setPropertyId(event.target.value ? Number(event.target.value) : undefined); refresh(); }}><option value="">All my listings</option>{data?.properties.map(property => <option key={property.id} value={property.id}>{property.title} · #{property.id}</option>)}</select></label>
      <button className="ph-primary" type="submit">Show / refresh</button>
    </form>
    {error && <p role="alert">{error} <button className="ph-outline" onClick={refresh}>Try again</button> <a href="/account">My account</a></p>}
    {loading ? <p role="status">Loading analytics…</p> : !error && data && <>
      <h2>Overview for {data.year}</h2>
      {!data.properties.length && <p>You have no listings yet. <a href="/owner">Create your first listing</a>.</p>}
      <div className="analytics-totals">{(Object.keys(metrics) as (keyof typeof metrics)[]).map(key => <div key={key}><span>{metrics[key]}</span><strong>{totals[key]}</strong></div>)}</div>
      <p><strong>Value of confirmed reservations: {money(values)}</strong></p>
      <p className="analytics-note">Value is split by night and currency. This is not a record of collected payments. Future confirmed reservations are included.</p>
      <label className="analytics-metric">Show chart<select value={metric} onChange={event => setMetric(event.target.value as keyof typeof metrics)}>{Object.entries(metrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <figure className="analytics-chart"><figcaption>{metrics[metric]} by month</figcaption>{data.months.map(month => <div className="analytics-bar" key={month.month}><span>{months[month.month - 1]}</span><div aria-hidden="true"><i style={{ width: `${month[metric] / maximum * 100}%` }} /></div><strong>{month[metric]}</strong></div>)}</figure>
      <div className="analytics-table" tabIndex={0} role="region" aria-label="Monthly analytics"><table><caption>Monthly data for {data.year}</caption><thead><tr><th scope="col">Month</th><th scope="col">Views</th><th scope="col">Confirmed</th><th scope="col">Cancelled</th><th scope="col">Nights</th><th scope="col">Booked value</th></tr></thead><tbody>{data.months.map(month => <tr key={month.month}><th scope="row">{months[month.month - 1]}</th><td>{month.views}</td><td>{month.reservations}</td><td>{month.cancelled}</td><td>{month.nights}</td><td>{money(month.booked_value_cents)}</td></tr>)}</tbody></table></div>
    </>}
    <details className="analytics-help"><summary>How do we calculate this data?</summary><p>Reservations are counted in the check-in month. Nights are split across stay months, excluding the check-out day. Cancelled reservations are excluded from nights and value. We use stored dates and the agreed reservation total.</p><p>A view is recorded when listing details are opened, at most once per day per listing and browser session (UTC). Opening from a card and opening the dedicated page are not duplicated in the same session. Signed-in owners' views of their own listings are not counted.</p><p>Views started being recorded when analytics were introduced; earlier views are unavailable. Zero means no recorded views. This is an approximate interest metric, not unique people. Tracking blockers may reduce the count.</p></details>
  </main></div>;
}
