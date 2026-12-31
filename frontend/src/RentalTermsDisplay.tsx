import type { RentalTerms } from "./rental-terms";
import { petsLabels } from "./rental-terms";
import { displayDate, stayMoney } from "./stay-types";

export default function RentalTermsDisplay({ terms, currency, snapshot = false }: { terms: RentalTerms; currency: string; snapshot?: boolean }) {
  if ([terms.deposit_cents, terms.monthly_bills_cents, terms.available_from, terms.minimum_rental_months, terms.pets_policy].every(value => value == null)) return null;
  return <section className="rental-terms" aria-label={snapshot ? "Terms when inquiry was sent" : "Rental terms"}>
    <h3>{snapshot ? "Listing terms when inquiry was sent" : "Rental terms"}</h3>
    <ul>
      {terms.deposit_cents != null && <li>Deposit: {terms.deposit_cents === 0 ? "No deposit" : stayMoney(terms.deposit_cents, currency)}</li>}
      {terms.monthly_bills_cents != null && <li>Estimated monthly bills: {stayMoney(terms.monthly_bills_cents, currency)}</li>}
      {terms.available_from && <li>Available from: {displayDate(terms.available_from)}</li>}
      {terms.minimum_rental_months != null && <li>Minimum rental duration: {terms.minimum_rental_months} months</li>}
      {terms.pets_policy && <li>Pets: {petsLabels[terms.pets_policy]}</li>}
    </ul>
  </section>;
}
