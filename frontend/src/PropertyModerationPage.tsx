import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import type { User } from "./types";
import type { ModerationAction, ModerationCase, ModerationEvent, ModerationPageData, PropertyReport } from "./moderation-types";
import { moderationLabels, reportCategories } from "./moderation-types";
import { stayMoney } from "./stay-types";
import "./property-home.css";
import "./stays.css";
import "./moderation.css";

function tokenSnapshot() { try { return localStorage.getItem("staysphere_token") ?? ""; } catch { return ""; } }
function subscribe(callback: () => void) { window.addEventListener("storage", callback); window.addEventListener("focus", callback); return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); }; }

export default function PropertyModerationPage() {
  const token = useSyncExternalStore(subscribe, tokenSnapshot);
  return <div className="stay-page moderation-page"><header><a className="ph-brand" href="/">staysphere.</a><a href="/account">My account</a></header><main id="main-content" tabIndex={-1}><h1>Reports & Listing Moderation</h1><nav><a href="/owner">My listings</a> · <a href="/account/notifications">Notifications</a></nav>{token ? <Authenticated key={token} token={token} /> : <p><a href="/account">Sign in</a> to review reports and decisions on your listings.</p>}</main></div>;
}

function Authenticated({ token }: { token: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    api.me().then(result => { if (active && tokenSnapshot() === token) setUser(result); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [token, retry]);
  return error ? <p role="alert">Account could not be loaded. <button onClick={() => { setError(false); setRetry(value => value + 1); }}>Try again</button></p> : user ? <Queue user={user} token={token} /> : <p role="status">Checking account…</p>;
}

function Queue({ user, token }: { user: User; token: string }) {
  const admin = user.role === "admin";
  const [tab, setTab] = useState<"reports" | "cases">("reports");
  const [status, setStatus] = useState("pending");
  const [caseState, setCaseState] = useState("");
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [reports, setReports] = useState<ModerationPageData<PropertyReport> | null>(null);
  const [cases, setCases] = useState<ModerationPageData<ModerationCase> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  function refresh(nextOffset = offset) { setLoading(true); setError(""); setOffset(nextOffset); setVersion(value => value + 1); }
  useEffect(() => {
    const controller = new AbortController();
    const task = tab === "reports" ? api.propertyReports(admin, status, offset, controller.signal).then(result => { if (!controller.signal.aborted) setReports(result); }) : api.moderationCases(admin, offset, controller.signal, caseState).then(result => { if (!controller.signal.aborted) setCases(result); });
    task.then(() => { if (!controller.signal.aborted) setLoading(false); }).catch(() => { if (!controller.signal.aborted) { setLoading(false); setError("Overview could not be loaded. Check your sign-in and try again."); } });
    return () => controller.abort();
  }, [admin, tab, status, caseState, offset, version]);
  const page = tab === "reports" ? reports : cases;
  return <>
    <div className="moderation-tabs"><button className="ph-outline" aria-pressed={tab === "reports"} onClick={() => { setTab("reports"); refresh(0); }}>{admin ? "User reports" : "My reports"}</button>{["owner", "admin"].includes(user.role) && <button className="ph-outline" aria-pressed={tab === "cases"} onClick={() => { setTab("cases"); refresh(0); }}>{admin ? "Decisions & owner requests" : "Decisions on my listings"}</button>}<button className="ph-outline" disabled={loading} onClick={() => refresh()}>Refresh overview</button></div>
    {admin && tab === "reports" && <label>Report status<select value={status} onChange={event => { setStatus(event.target.value); refresh(0); }}><option value="pending">Pending review</option><option value="dismissed">Dismissed</option><option value="action_taken">Action taken</option></select></label>}
    {admin && tab === "cases" && <label>Listing status<select value={caseState} onChange={event => { setCaseState(event.target.value); refresh(0); }}><option value="">All statuses</option>{(["appealed", "suspended", "clear"] as const).map(value => <option key={value} value={value}>{moderationLabels[value]}</option>)}</select></label>}
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Loading overview…</p> : !error && <>
      <p>Total: {page?.total ?? 0}</p>{!page?.items.length && <p>No items to display.</p>}
      {tab === "reports" ? reports?.items.map(report => <article key={report.id} className="moderation-card"><h2>Report #{report.id} · {report.listing.title}</h2><p>{moderationLabels[report.status]} · {reportCategories[report.category]}</p><p className="moderation-note">{report.details}</p><details><summary>Listing at time of report</summary><p>{report.snapshot.title} · {report.snapshot.city} · {stayMoney(report.snapshot.price_cents, report.snapshot.currency)}</p><p className="moderation-note">{report.snapshot.description}</p></details>{admin && <><a href={`/owner/properties/${report.property_id}/preview`}>Private listing preview</a>{report.status === "pending" && <Decision key={`${report.id}:${report.listing.version}`} listing={report.listing} reportId={report.id} actions={report.listing.state === "clear" ? ["dismiss", "hide"] : ["dismiss"]} token={token} onDone={() => refresh()} />}</>}</article>) : cases?.items.map(listing => <article key={listing.id} className="moderation-card"><h2>{listing.title} · #{listing.id}</h2><p><strong>{moderationLabels[listing.state]}</strong></p>{listing.note && <p className="moderation-note">Administrator note: {listing.note}</p>}{listing.appeal && <p className="moderation-note">Latest owner request: {listing.appeal}</p>}
        <p><a href={`/owner/properties/${listing.id}/preview`}>Private listing preview</a> · <a href="/owner">Edit draft</a></p>{listing.state === "clear" && !listing.is_published && <p>Publishing ban has been lifted. Review your draft and publish it from your panel.</p>}
        {((admin && listing.state !== "clear") || (!admin && listing.state === "suspended")) && <Decision key={`${listing.id}:${listing.version}`} listing={listing} actions={admin ? listing.state === "appealed" ? ["restore", "uphold"] : ["restore"] : ["appeal"]} token={token} onDone={() => refresh()} />}
        <History propertyId={listing.id} />
      </article>)}
      <nav className="ph-pagination" aria-label="Moderation pages"><button className="ph-outline" disabled={offset === 0} onClick={() => refresh(Math.max(0, offset - 20))}>Previous</button><button className="ph-outline" disabled={!page?.has_next} onClick={() => refresh(offset + 20)}>Next</button></nav>
    </>}
  </>;
}

const actionLabels = { hide: "Suspend listing", dismiss: "Close report without removal", appeal: "Request another review", restore: "Lift publishing ban", uphold: "Uphold suspension" };
function Decision({ listing, reportId, actions, onDone, token }: { listing: ModerationCase; reportId?: number; actions: ModerationAction["action"][]; onDone: () => void; token: string }) {
  const [note, setNote] = useState("");
  const [action, setAction] = useState(actions[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const requestId = useRef("");
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function submit() {
    if (busy || stale || tokenSnapshot() !== token) return;
    setBusy(true); setError("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    try {
      await api.moderateProperty(listing.id, { request_id: requestId.current, version: listing.version, action, note: note.trim() }, reportId);
      if (mounted.current && tokenSnapshot() === token) onDone();
    } catch (err) {
      if (mounted.current && tokenSnapshot() === token) {
        const conflict = err instanceof ApiError && err.status === 409;
        setStale(conflict); setError(conflict ? "The decision was updated in the meantime. Refresh the overview before making a new decision." : "Change was not confirmed. Check your access and try again; the same request will not be duplicated.");
      }
    } finally { if (mounted.current) setBusy(false); }
  }
  return <form onSubmit={event => { event.preventDefault(); void submit(); }}><fieldset disabled={busy || stale}>
    <label>Action<select value={action} onChange={event => { setAction(event.target.value as typeof action); requestId.current = ""; }}>{actions.map(value => <option value={value} key={value}>{actionLabels[value]}</option>)}</select></label>
    <label>Reason for owner and administration<textarea required minLength={10} maxLength={2000} value={note} onChange={event => { setNote(event.target.value); requestId.current = ""; }} /></label>
    <p>{action === "hide" ? "The listing will be removed from public offers. Existing reservations remain valid." : action === "restore" ? "The owner will be able to publish the draft; the listing is not published automatically now." : "This text remains in moderation history. Do not copy personal details of the reporter."}</p>
    <button className="ph-primary" type="submit" disabled={note.trim().length < 10}>{actionLabels[action]}</button>
  </fieldset>{error && <p role="alert">{error}</p>}</form>;
}

function History({ propertyId }: { propertyId: number }) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<ModerationPageData<ModerationEvent> | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.moderationHistory(propertyId, offset, controller.signal).then(result => { if (!controller.signal.aborted) setData(result); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [open, propertyId, offset, retry]);
  function reload(next = offset) { setData(null); setError(false); setOffset(next); setRetry(value => value + 1); }
  return <section><button className="ph-outline" aria-expanded={open} onClick={() => { if (!open) reload(0); setOpen(value => !value); }}>Decision history</button>{open && (error ? <p role="alert">History could not be loaded. <button onClick={() => reload()}>Try again</button></p> : !data ? <p role="status">Loading history…</p> : <><ol>{data.items.map(event => <li key={event.id}><strong>{moderationLabels[event.action]}</strong> · {new Date(event.created_at).toLocaleString("en-US")}<p className="moderation-note">{event.note}</p></li>)}</ol><button disabled={offset === 0} onClick={() => reload(Math.max(0, offset - 20))}>Newer decisions</button><button disabled={!data.has_next} onClick={() => reload(offset + 20)}>Older decisions</button></>)}</section>;
}
