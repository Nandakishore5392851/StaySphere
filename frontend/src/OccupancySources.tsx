import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import CalendarImportFreshness from "./CalendarImportFreshness";
import OccupancySync from "./OccupancySync";

export type OccupancySource = { id: number; name: string; revision: number; last_attempt_at: string | null; last_success_at: string | null; last_status: "applied" | "conflict" | null };

export default function OccupancySources({ propertyId, value, revision, busy, onBusy, onChange, onRemoved }: {
  propertyId: number; value?: number; revision: number; busy: boolean; onBusy: (value: boolean) => void;
  onChange: (value?: number) => void; onRemoved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<OccupancySource[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const live = useRef(true);
  const inFlight = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (confirm) cancel.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.occupancySources(propertyId, controller.signal).then(result => {
      if (!controller.signal.aborted) { setRows(result); setLoading(false); }
    }).catch(() => { if (!controller.signal.aborted) { setError("Sources could not be loaded. Please try again."); setLoading(false); } });
    return () => controller.abort();
  }, [open, propertyId, revision, version]);
  async function change(remove: boolean) {
    if (inFlight.current || busy || (!remove && !name.trim())) return;
    inFlight.current = true; onBusy(true); setError("");
    try {
      if (remove && value) {
        await api.removeOccupancySource(propertyId, value);
        if (!live.current) return;
        onChange(undefined); onRemoved(); setConfirm(false);
      } else {
        const created = await api.createOccupancySource(propertyId, name.trim());
        if (!live.current) return;
        onChange(created.id); setName("");
      }
      setVersion(current => current + 1);
    } catch { if (live.current) setError("Source change was not confirmed. Refresh sources and try again. Up to 10 sources are allowed per venue."); }
    finally { inFlight.current = false; if (live.current) onBusy(false); }
  }
  const selected = rows.find(row => row.id === value);
  const timestamp = (value: string | null) => value ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value)) + " UTC" : "No import recorded";
  return <section aria-label="Calendar sources">
    <button disabled={busy} aria-expanded={open} onClick={() => { if (!open) setLoading(true); setOpen(current => !current); }}>{open ? "Hide sources" : "Import by calendar source"}</button>
    {value && !open && <p>A calendar source is selected. Confirming may remove its previous blocks.</p>}
    {open && <>
      <p>Select the same source when manually importing its complete calendar. Manual changes apply after confirmation. You can enable automatic refresh separately for the selected source.</p>
      {loading && <p role="status">Loading sources…</p>}
      <label>Source for this import<select disabled={busy || loading} value={value ?? ""} onChange={event => { onChange(event.target.value ? Number(event.target.value) : undefined); setConfirm(false); }}>
        <option value="">No source — only add blocks</option>
        {value && !selected && <option value={value}>Source unavailable — refresh list or select another</option>}
        {rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      {selected && <><p>Last attempt: {timestamp(selected.last_attempt_at)}. {selected.last_status === "conflict" ? "Conflict: previous blocks were kept." : selected.last_status === "applied" ? "Import succeeded." : "Source has not been imported yet."}</p><p>Last successful import: {timestamp(selected.last_success_at)}.</p></>}
      {selected && <CalendarImportFreshness key={`${selected.id}:${selected.last_success_at}:${selected.last_status}`} source={selected} />}
      {selected && <OccupancySync key={selected.id} propertyId={propertyId} sourceId={selected.id} busy={busy} onBusy={onBusy} onChanged={() => { onChange(value); setVersion(current => current + 1); }} />}
      <label>New source name (no link)<input maxLength={80} disabled={busy} value={name} onChange={event => setName(event.target.value)} /></label>
      <button disabled={busy || loading || !name.trim()} onClick={() => void change(false)}>Add source</button>
      {value && (confirm ? <fieldset disabled={busy}><legend>Remove the source and all of its active blocks? Reservations and other blocks remain.</legend><button onClick={() => void change(true)}>Confirm source removal</button><button ref={cancel} onClick={() => setConfirm(false)}>Cancel source removal</button></fieldset> : <button disabled={busy} onClick={() => setConfirm(true)}>Remove source and its blocks</button>)}
      <button disabled={busy || loading} onClick={() => { setError(""); setLoading(true); setVersion(current => current + 1); }}>Refresh sources</button>
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}
