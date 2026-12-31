export const detailOptions = {
  property_type: { apartment: "Apartment", house: "House" },
  heating: { district: "District / Central", electric: "Electric", gas: "Gas", heat_pump: "Heat pump", solid_fuel: "Solid fuel", other: "Other" },
  furnishing: { furnished: "Furnished", partial: "Semi-furnished", unfurnished: "Unfurnished" },
};
export type PropertyDetails = {
  property_type?: keyof typeof detailOptions.property_type | null;
  neighborhood?: string | null;
  floor?: number | null;
  heating?: keyof typeof detailOptions.heating | null;
  furnishing?: keyof typeof detailOptions.furnishing | null;
  has_elevator?: boolean | null;
  has_parking?: boolean | null;
  has_terrace?: boolean | null;
};
export const detailLabels: Record<keyof PropertyDetails, string> = { property_type: "Property type", neighborhood: "Neighborhood", floor: "Floor", heating: "Heating", furnishing: "Furnishing", has_elevator: "Elevator", has_parking: "Parking", has_terrace: "Terrace" };
export const detailKeys = Object.keys(detailLabels) as (keyof PropertyDetails)[];

export function readDetails(fields: FormData): PropertyDetails {
  const data: Record<string, unknown> = {};
  for (const key of detailKeys) {
    const value = String(fields.get(key) ?? "").trim();
    data[key] = value === "" ? null : key === "floor" ? Number(value) : key.startsWith("has_") ? value === "true" : value;
  }
  return data as PropertyDetails;
}

export function detailEntries(details: PropertyDetails) {
  return detailKeys.flatMap(key => {
    const value = details[key];
    if (value === undefined || value === null || value === "") return [];
    const label = typeof value === "boolean" ? (value ? "Yes" : "No") : key === "floor" && value === 0 ? "Ground floor" : key in detailOptions ? (detailOptions[key as keyof typeof detailOptions] as Record<string, string>)[String(value)] : String(value);
    return [[detailLabels[key], label]];
  });
}
