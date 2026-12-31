import type { RentalTerms } from "./rental-terms";
import { petsLabels } from "./rental-terms";

export default function RentalTermsFields({ value }: { value: RentalTerms }) {
  return <>
    <h3 className="ph-form-wide">Long-term rental terms</h3>
    <small className="ph-form-wide">Optional fields. Amounts are in the listing currency. Enter 0 if there is no deposit or additional cost. Changes apply to new inquiries.</small>
    <label>Deposit<input name="deposit" type="number" min="0" max="10000000000" step="0.01" defaultValue={value.deposit_cents == null ? "" : value.deposit_cents / 100} /></label>
    <label>Estimated monthly bills<input name="monthly_bills" type="number" min="0" max="10000000000" step="0.01" defaultValue={value.monthly_bills_cents == null ? "" : value.monthly_bills_cents / 100} /></label>
    <label>Available from<input name="available_from" type="date" defaultValue={value.available_from ?? ""} /></label>
    <label>Minimum rental duration (months)<input name="minimum_rental_months" type="number" min="1" max="120" defaultValue={value.minimum_rental_months ?? ""} /></label>
    <label>Pets<select name="pets_policy" defaultValue={value.pets_policy ?? ""}><option value="">Not specified</option>{Object.entries(petsLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
  </>;
}
