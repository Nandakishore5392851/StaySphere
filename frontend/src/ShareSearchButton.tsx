import { useEffect, useId, useRef, useState } from "react";

export default function ShareSearchButton({ path }: { path: string }) {
  return <SearchLink key={path} path={path} />;
}

function SearchLink({ path }: { path: string }) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const manualInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  useEffect(() => { if (status === "manual") manualInput.current?.focus(); }, [status]);
  const url = `${window.location.origin}${path}`;
  async function copy() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true);
    setStatus(null);
    try { await navigator.clipboard.writeText(url); setStatus("copied"); }
    catch { setStatus("manual"); manualInput.current?.focus(); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <div className="ph-share-search">
    <button type="button" className="ph-outline" disabled={busy} onClick={() => void copy()}>{busy ? "Copying…" : "Copy search link"}</button>
    {status === "copied" && <p role="status">Search link copied.</p>}
    {status === "manual" && <><p id={hintId} role="alert">Copy failed. The link is selected for manual copying.</p><label>Copy search link manually<input ref={manualInput} aria-describedby={hintId} readOnly value={url} onFocus={event => event.target.select()} /></label></>}
  </div>;
}
