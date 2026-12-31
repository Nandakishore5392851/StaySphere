import type { PropertyListing, OfferType } from "./property-types";
import "./listing-completeness.css";

export default function ListingCompleteness({ listing, fields, type, busy, onPhotos }: {
  listing: PropertyListing | null; fields: FormData | null; type: OfferType; busy: boolean; onPhotos: () => void;
}) {
  function value(name: string, saved?: unknown) {
    return fields ? String(fields.get(name) ?? "").trim() : String(saved ?? "").trim();
  }
  const hints: { label: string; field: string }[] = [];
  if (value("description", listing?.description).length < 20) hints.push({ label: "Add a description of at least 20 characters", field: "description" });
  if (!value("contact_email", listing?.contact_email)) hints.push({ label: "Add a contact email address", field: "contact_email" });
  const details = [
    ["property_type", "Specify property type"], ["neighborhood", "Add neighborhood"],
    ["heating", "Specify heating"], ["furnishing", "Specify furnishing"],
  ] as const;
  for (const [field, label] of details) if (!value(field, listing?.[field])) hints.push({ label, field });
  if (type === "long_term") {
    const terms = [
      ["deposit", listing?.deposit_cents, "Specify deposit (0 if none)"],
      ["monthly_bills", listing?.monthly_bills_cents, "Specify estimated monthly bills (0 if none)"],
      ["available_from", listing?.available_from, "Specify when the property is available"],
      ["minimum_rental_months", listing?.minimum_rental_months, "Specify minimum rental duration"],
      ["pets_policy", listing?.pets_policy, "Specify pets policy"],
    ] as const;
    for (const [field, saved, label] of terms) if (!value(field, saved)) hints.push({ label, field });
  }
  const needsPhotos = !listing?.photos?.length;
  return <aside className="listing-completeness" aria-label="Listing recommendations">
    <h4>Complete your listing</h4>
    <p>Recommendations update as you fill out the form. Save changes with the "Save listing" button. These recommendations do not add extra publishing requirements.</p>
    {!hints.length && !needsPhotos ? <p>All recommended details and photos have been added.</p> : <ul>
      {needsPhotos && <li>{listing ? <button type="button" disabled={busy} onClick={onPhotos}>Add photos</button> : "You can add photos after saving the listing for the first time."}</li>}
      {hints.map(hint => <li key={hint.field}><button type="button" disabled={busy} onClick={event => {
        const field = event.currentTarget.form?.elements.namedItem(hint.field);
        if (field instanceof HTMLElement) field.focus();
      }}>{hint.label}</button></li>)}
    </ul>}
  </aside>;
}
