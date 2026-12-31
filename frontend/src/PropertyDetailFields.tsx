import { detailKeys, detailLabels, detailOptions } from "./property-details";
import type { PropertyDetails } from "./property-details";

export default function PropertyDetailFields({ value = {}, search = false }: { value?: PropertyDetails; search?: boolean }) {
  return <>{detailKeys.map(key => <label key={key}>{detailLabels[key]}
    {key === "neighborhood" ? <input name={key} maxLength={100} defaultValue={value[key] ?? ""} /> : key === "floor" ? <><input name={key} type="number" min={-2} max={200} step={1} defaultValue={value[key] ?? ""} /><small>0 = ground floor; -1 and -2 = below-ground floors.</small></> : <select name={key} defaultValue={value[key] == null ? "" : String(value[key])}>
      <option value="">{search ? "All options" : "Not specified"}</option>
      {key.startsWith("has_") ? <><option value="true">Yes</option><option value="false">No</option></> : Object.entries(detailOptions[key as keyof typeof detailOptions]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>}
  </label>)}</>;
}
