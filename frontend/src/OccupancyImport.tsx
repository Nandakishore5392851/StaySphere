import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { displayDate } from "./stay-types";
import OccupancyImportHistory from "./OccupancyImportHistory";
import OccupancySources from "./OccupancySources";

export type OccupancyImportResult = {
  ranges: { check_in: string; check_out: string; status: "ready" | "existing" | "conflict"; conflicts?: { check_in: string; check_out: string; kind: "reservation" | "block" }[] }[];
  ignored: number;
  clipped: number;
  applied: boolean;
  created: number;
  removed?: number;
  source_revision?: number | null;
  removed_ranges?: { check_in: string; check_out: string }[];
};

function snapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}

export default function OccupancyImport({ propertyId, onImported }: { propertyId: number; onImported: () => void }) {
  const session = useSyncExternalStore(subscribe, snapshot);
  return <ImportPanel key={`${propertyId}:${session}`} propertyId={propertyId} session={session} onImported={onImported} />;
}

function ImportPanel({ propertyId, session, onImported }: { propertyId: number; session: string; onImported: () => void }) {
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OccupancyImportResult | null>(null);
  const [error, setError] = useState("");
  const [historyVersion, setHistoryVersion] = useState(0);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceId, setSourceId] = useState<number>();
  const inFlight = useRef(false);
  const live = useRef(true);
  const report = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (result) report.current?.focus(); }, [result]);
  function current() { return live.current && snapshot() === session; }

  async function selectFile(file?: File) {
    if (inFlight.current) return;
    setResult(null); setContent(""); setError(""); setSourceUrl("");
    if (!file) return;
    if (file.size > 100_000) { setError("File can be at most 100 KB."); return; }
    inFlight.current = true; setBusy(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (current()) setContent(text);
    } catch { if (current()) setError("File could not be read as UTF-8 text."); }
    finally { inFlight.current = false; if (current()) setBusy(false); }
  }

  async function fetchUrl() {
    if (busy || inFlight.current || !sourceUrl.trim() || !current()) return;
    inFlight.current = true; setBusy(true); setError(""); setContent(""); setResult(null);
    if (fileInput.current) fileInput.current.value = "";
    try {
      const fetched = await api.fetchOccupancyUrl(propertyId, sourceUrl.trim());
      if (!current()) return;
      const preview = sourceId ? await api.importOccupancy(propertyId, fetched.content, false, sourceId) : await api.importOccupancy(propertyId, fetched.content, false);
      if (!current()) return;
      setContent(fetched.content); setResult(preview); setSourceUrl("");
    } catch (err) {
      if (current()) setError(err instanceof ApiError && err.status === 429 ? err.message
        : err instanceof ApiError && err.status === 503 ? "URL import is currently unavailable. An administrator must configure allowed domains; you can import an .ics file."
        : "Calendar could not be fetched. Check the HTTPS link and approved domain. Only all-day non-recurring iCal events up to 100 KB are supported. Try again or import a file.");
    } finally { inFlight.current = false; if (current()) setBusy(false); }
  }

  async function submit(apply: boolean) {
    if (busy || inFlight.current || !content || !current()) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const next = sourceId ? await api.importOccupancy(propertyId, content, apply, sourceId, apply ? result?.source_revision ?? undefined : undefined) : await api.importOccupancy(propertyId, content, apply);
      if (!current()) return;
      setResult(next);
      if (next.applied) onImported();
    } catch (err) {
      if (current() && err instanceof ApiError && err.status === 409) {
        setResult(null); setError("Source changed since preview. Repeat preview before confirming."); return;
      }
      if (current()) setError(err instanceof ApiError && [400, 422].includes(err.status)
        ? "File is not supported. Use iCal 2.0 with up to 100 all-day events (VALUE=DATE), without recurrence, times, DURATION, or extra components."
        : "Import was not confirmed. Check your sign-in and repeat preview; already saved identical dates will not be duplicated.");
    } finally {
      inFlight.current = false;
      if (current()) {
        setBusy(false);
        if (apply) setHistoryVersion(value => value + 1);
      }
    }
  }

  const conflicts = result?.ranges.some(item => item.status === "conflict");
  const labels = { ready: "New block", existing: "Already blocked", conflict: "Conflict — check dates" };
  return <section aria-label="Import availability from calendar">
    <h4>Import iCal file</h4>
    <OccupancyImportHistory propertyId={propertyId} revision={historyVersion} />
    <OccupancySources propertyId={propertyId} value={sourceId} revision={historyVersion} busy={busy} onBusy={setBusy} onChange={value => { setSourceId(value); setResult(null); setError(""); }} onRemoved={onImported} />
    <p>One-time import of all-day events, without automatic refresh. Dates apply to all listings for the same property. Event titles and guest details are not stored.</p>
    <p>Only dates from today up to 365 days ahead are imported. Overlapping and adjacent dates from the file are merged. The end date is free for a new check-in.</p>
    <label>Private iCal HTTPS link<input type="password" autoComplete="off" spellCheck={false} maxLength={2048} disabled={busy} value={sourceUrl} onChange={event => { setSourceUrl(event.target.value); setContent(""); setResult(null); setError(""); if (fileInput.current) fileInput.current.value = ""; }} /></label>
    <p>The link must be from an administrator-approved domain. Keep it private like a password. Fetching is one-time; confirming imports the previewed snapshot without re-fetching or tracking changes.</p>
    <button disabled={busy || !sourceUrl.trim()} onClick={() => void fetchUrl()}>Fetch and preview link</button>
    <label>iCal file (.ics, up to 100 KB)<input ref={fileInput} type="file" accept=".ics,text/calendar" disabled={busy} onChange={event => void selectFile(event.target.files?.[0])} /></label>
    <button disabled={busy || !content} onClick={() => void submit(false)}>Preview import</button>
    {busy && <p role="status">Processing calendar…</p>}
    {error && <p role="alert">{error}</p>}
    {result && <div ref={report} tabIndex={-1} aria-label="Calendar preview result">
      <p>Ignored events: {result.ignored}. Clipped to supported period: {result.clipped}.</p>
      {result.ranges.length === 0 && <p>No occupied dates to import in the next 365 days.</p>}
      <ul>{result.ranges.map(item => <li key={`${item.check_in}:${item.check_out}`}>{displayDate(item.check_in)} — {displayDate(item.check_out)}: {labels[item.status]}
        {item.status === "conflict" && !!item.conflicts?.length && <ul aria-label={`Occupied dates for ${displayDate(item.check_in)}`}>{item.conflicts.map((conflict, index) => <li key={`${conflict.kind}:${conflict.check_in}:${conflict.check_out}:${index}`}>{conflict.kind === "reservation" ? "Reservation or preparation time" : "Existing block"}: {displayDate(conflict.check_in)} — {displayDate(conflict.check_out)}</li>)}</ul>}
      </li>)}</ul>
      {conflicts && <p>Showing occupied ranges that prevent import, including reservation preparation time. The end date is free. Check reservations or blocks before previewing again.</p>}
      {sourceId && <p>{result.applied ? "Source blocks removed" : "Selected source blocks to remove on confirm"}: {result.removed ?? 0}. Manual blocks and reservations are not removed.</p>}
      {!!result.removed_ranges?.length && <ul aria-label="Source blocks to remove">{result.removed_ranges.map(item => <li key={`${item.check_in}:${item.check_out}`}>{displayDate(item.check_in)} — {displayDate(item.check_out)}</li>)}</ul>}
      {result.applied ? <p role="status">Import completed. New blocks: {result.created}. You can remove them individually from the blocks list.</p> : <>
        {conflicts && <p role="alert">Conflicts exist with reservations, preparation time, or blocks. No dates were imported. Fix the file or availability and preview again.</p>}
        <p>Confirming adds the shown new blocks. Existing reservations and blocks are not changed. Availability is rechecked on confirmation.</p>
        <button disabled={busy || conflicts || (!result.ranges.length && !result.removed)} onClick={() => void submit(true)}>Confirm block import</button>
      </>}
      <button disabled={busy} onClick={() => { setResult(null); setContent(""); setError(""); if (fileInput.current) { fileInput.current.value = ""; fileInput.current.focus(); } }}>Close preview</button>
    </div>}
  </section>;
}
