import type { SeasonalRate } from "./seasonal-rates";
import { displayDate, stayMoney } from "./stay-types";
import "./seasonal-rates.css";

export default function SeasonalRateSummary({ rates, currency }: { rates?: SeasonalRate[]; currency: string }) {
  if (!rates?.length) return null;
  return <details className="seasonal-summary"><summary>Seasonal prices ({rates.length})</summary><p>Outside the listed periods, the base price applies. The end date is excluded. The final breakdown is calculated for your selected dates.</p><ul>{rates.map(rate => <li key={rate.start}>{rate.label && <strong>{rate.label}: </strong>}{displayDate(rate.start)} – {displayDate(rate.end)} · {stayMoney(rate.price_cents, currency)} / night</li>)}</ul></details>;
}
