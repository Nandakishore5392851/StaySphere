import type { PropertyListing } from "./property-types";

export function comparisonRestriction(items: PropertyListing[], property: PropertyListing) {
  if (items.some(item => item.id === property.id)) return "";
  if (items.length >= 3) return "You can compare up to three listings. Remove one from your selection.";
  if (items.length && (items[0].offer_type !== property.offer_type || items[0].currency !== property.currency)) return "Select listings with the same offer type and currency, or clear the comparison.";
  return "";
}

