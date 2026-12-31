import { useEffect, useState } from "react";
import { api } from "./api";

export type OccupancyImportRun = {
  id: number;
  created_at: string;
  status: "applied" | "conflict";
  created: number;
  existing: number;
  conflicts: number;
  ignored: number;
  clipped: number;
};

export default function OccupancyImportHistory({ propertyId, revision }: { propertyId: number; revision: number }) {
  const [open, setOpen] = useState(false);
  return <section aria-label="Import history">
    <button aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "Hide import history" : "Calendar import history"}</button>
    {open && <History key={`${propertyId}:${revision}`} propertyId={propertyId} />}
  </section>;
}

function History({ propertyId }: { propertyId: number }) {
  const [rows, setRows] = useState<OccupancyImportRun[] | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.occupancyImportHistory(propertyId, controller.signal).then(value => {
      if (!controller.signal.aborted) setRows(value);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [propertyId, version]);
  const loading = rows === null && !error;
  const format = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return <div>
    <h4>Last 10 confirmed import attempts</h4>
    <p>History applies to all listings for the same property and includes manual and automatic imports. Previews, fetch errors, and invalid files are not recorded; check auto-sync status in its separate panel. Imports from before history was added are not shown.</p>
    {loading && <p role="status">Loading history…</p>}
    {error && <p role="alert">History could not be loaded. Please try again.</p>}
    {rows?.length === 0 && <p role="status">No import attempts recorded yet.</p>}
    {rows && rows.length > 0 && <ol>{rows.map(row => <li key={row.id}>
      <p><time dateTime={row.created_at}>{format.format(new Date(row.created_at))} UTC</time> — {row.status === "conflict" ? "Import blocked due to conflict" : row.created === 0 ? "Import completed with no new blocks" : "Import succeeded"}</p>
      <p>New blocks: {row.created}. Already blocked: {row.existing}. Conflicts: {row.conflicts}. Ignored events: {row.ignored}. Clipped events: {row.clipped}.</p>
      {row.status === "conflict" && <p>No blocks were added by this attempt. Preview the file again to inspect current conflicts.</p>}
    </li>)}</ol>}
    <button disabled={loading} onClick={() => { setRows(null); setError(false); setVersion(value => value + 1); }}>Refresh import history</button>
  </div>;
}
