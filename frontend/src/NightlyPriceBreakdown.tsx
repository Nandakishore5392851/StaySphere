import type { NightlyPrice } from "./stay-types";
import { displayDate, stayMoney } from "./stay-types";
import "./seasonal-rates.css";

export default function NightlyPriceBreakdown({ prices, currency }: { prices?: NightlyPrice[] | null; currency: string }) {
  if (!prices?.length) return null;
  return <details className="nightly-breakdown"><summary>Nightly breakdown ({prices.length})</summary><div className="nightly-breakdown-scroll" tabIndex={0} aria-label="Prices by date"><table><caption>Price for each night of stay</caption><thead><tr><th scope="col">Night of</th><th scope="col">Price</th></tr></thead><tbody>{prices.map(night => <tr key={night.date}><th scope="row">{displayDate(night.date)}</th><td>{stayMoney(night.price_cents, currency)}</td></tr>)}</tbody></table></div></details>;
}
