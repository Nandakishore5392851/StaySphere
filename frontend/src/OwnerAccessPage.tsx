import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import type { User } from "./types";
import type { OwnerAccessRequest, OwnerAccessPageData } from "./owner-access-types";
import "./owner-access.css";

const labels = { pending: "Pending", approved: "Approved", rejected: "Rejected" };
function failure(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Please sign in again to continue. If your request was approved, your previous session was revoked.";
    if (error.status === 403) return "Access denied. Check your role and email verification. Changes are unavailable in demo mode.";
    if (error.status === 409) return "The request or account changed in the meantime. Refresh before retrying.";
    if (error.status === 429) return error.message;
  }
  return "Request was not confirmed. Check your connection and try again; a saved request will not be duplicated.";
}
function tokenSnapshot() { return localStorage.getItem("staysphere_token") ?? ""; }
function subscribe(callback: () => void) { window.addEventListener("storage", callback); window.addEventListener("focus", callback); return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); }; }
export default function OwnerAccessPage({ admin = false }: { admin?: boolean }) {
  const token = useSyncExternalStore(subscribe, tokenSnapshot);
  return <AccessContent key={`${admin}:${token}`} admin={admin} token={token} />;
}
function AccessContent({ admin, token }: { admin: boolean; token: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<OwnerAccessPageData | null>(null);
  const [status, setStatus] = useState("pending");
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [details, setDetails] = useState("");
  const [detailsError, setDetailsError] = useState("");
  const detailsInput = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState("");
  const requestId = useRef("");
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  function refresh(nextOffset = offset) { focusResults.current = true; setLoading(true); setError(""); setPage(null); setOffset(nextOffset); setVersion(value => value + 1); }
  useEffect(() => {
    if (!loading && page && focusResults.current) {
      resultsHeading.current?.focus();
      focusResults.current = false;
    }
  }, [loading, page]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    api.me().then(async current => {
      if (!active || tokenSnapshot() !== token) return;
      setUser(current);
      if (admin && current.role !== "admin") { setError("This view is available only to administrators."); setLoading(false); return; }
      const result = await api.ownerAccessRequests(admin, status, offset, controller.signal);
      if (active && tokenSnapshot() === token) {
        if (offset > 0 && result.items.length === 0) {
          setMessage("This page no longer has requests. Showing the first page.");
          focusResults.current = true;
          setOffset(0);
          return;
        }
        setPage(result); setLoading(false);
      }
    }).catch(error => { if (active) { setError(failure(error)); setLoading(false); } });
    return () => { active = false; controller.abort(); };
  }, [admin, status, offset, version, token]);
  async function submit() {
    if (busy) return;
    const length = Array.from(details.trim()).length;
    if (length < 20 || length > 2000) {
      setDetailsError("Enter a description between 20 and 2000 characters, excluding leading and trailing spaces.");
      detailsInput.current?.focus();
      return;
    }
    setDetailsError("");
    setBusy(true); setError(""); setMessage("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    try {
      await api.requestOwnerAccess(details.trim(), requestId.current);
      setDetails(""); requestId.current = ""; setMessage("Request submitted. An administrator will review it; owner access has not been granted yet."); refresh(0);
    } catch (error) { setError(failure(error)); }
    finally { setBusy(false); }
  }
  return <div className="owner-access-page"><header><a href="/">staysphere.</a><a href="/account">My account / sign in</a></header><main id="main-content" tabIndex={-1}>
    <h1>{admin ? "Owner access requests" : "Become an owner on StaySphere"}</h1>
    <p>{admin ? "Review the request and verify the applicant's authorization before deciding. The reason will be visible to the user." : "Approved owner access is required to publish properties. Submitting a request does not grant the role automatically."}</p>
    <nav><a href="/help#vlasnici">How does publishing work?</a>{user?.role === "admin" && <a href={admin ? "/owner-access" : "/admin/owner-access"}>{admin ? "My access" : "Admin review"}</a>}<button disabled={busy || loading} onClick={() => refresh()}>Refresh requests</button></nav>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Loading requests…</p> : page && user && <>
      {!admin && offset === 0 && (user.role === "owner" || user.role === "admin" ? <p>Owner access is active. <a href="/owner">Open owner panel</a></p> : !user.email_verified ? <p><a href="/verify-email">Verify your email address</a> before submitting a request.</p> : <>
        {page.items.some(item => item.status === "pending") ? <p>Your request is awaiting an administrator's decision.</p> : <form noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
          <h2>Request access</h2><p>Describe the properties you plan to list and your authority to manage them. Do not send ID documents, bank numbers, or other sensitive data. This text is visible to administrators.</p>
          <label>Description of planned listings<textarea ref={detailsInput} required aria-invalid={Boolean(detailsError)} aria-describedby={`owner-details-help owner-details-count${detailsError ? " owner-details-error" : ""}`} disabled={busy} value={details} onChange={event => { setDetails(event.target.value); setDetailsError(""); requestId.current = ""; }} /></label>
          <p id="owner-details-help">20–2000 characters excluding leading/trailing spaces. After a rejection, a new request is allowed 24 hours after the previous submission.</p>
          <p id="owner-details-count">Characters: {Array.from(details.trim()).length} / 2000</p>
          {detailsError && <p id="owner-details-error" role="alert">{detailsError}</p>}
          <button disabled={busy}>{busy ? "Sending…" : "Submit request"}</button>
        </form>}
      </>)}
      {admin && <label>Request status<select disabled={busy} value={status} onChange={event => { setStatus(event.target.value); refresh(0); }}>{Object.entries(labels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>}
      <h2 ref={resultsHeading} tabIndex={-1}>{admin ? "Review requests" : "Your request history"}</h2>
      {!page.items.length && <p>No requests to display.</p>}
      {page.items.map(item => <RequestCard key={item.id} item={item} admin={admin} busy={busy} onDecision={async (action, note) => {
        setBusy(true); setError(""); setMessage("");
        try { await api.decideOwnerAccess(item.id, action, note); setMessage("Decision saved and the user has been notified in the app."); refresh(0); }
        catch (error) { setError(failure(error)); }
        finally { setBusy(false); }
      }} />)}
      <nav aria-label="Request pages"><button disabled={busy || offset === 0} onClick={() => refresh(Math.max(0, offset - 20))}>Previous</button><span>Page {offset / 20 + 1}</span><button disabled={busy || !page.has_next} onClick={() => refresh(offset + 20)}>Next</button></nav>
    </>}
  </main></div>;
}
function RequestCard({ item, admin, busy, onDecision }: { item: OwnerAccessRequest; admin: boolean; busy: boolean; onDecision: (action: "approved" | "rejected", note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const noteId = `owner-note-${item.id}`;
  const noteLength = Array.from(note.trim()).length;
  function chooseAction(next: "approved" | "rejected") {
    if (noteLength < 10 || noteLength > 2000) {
      setNoteError("Enter a reason between 10 and 2000 characters, excluding leading and trailing spaces.");
      noteInput.current?.focus();
      return;
    }
    setNoteError("");
    setAction(next);
  }
  const [action, setAction] = useState<"approved" | "rejected" | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const approve = useRef<HTMLButtonElement>(null);
  const reject = useRef<HTMLButtonElement>(null);
  const restore = useRef<"approved" | "rejected" | null>(null);
  useEffect(() => {
    if (action) cancel.current?.focus();
    else if (restore.current) {
      (restore.current === "approved" ? approve : reject).current?.focus();
      restore.current = null;
    }
  }, [action]);
  return <article><h3>Request #{item.id} — {labels[item.status]}</h3>{admin && <p>User #{item.user_id} · {item.email}</p>}<p>{new Date(item.created_at).toLocaleString("en-US")}</p><p className="owner-access-text">{item.details}</p>{item.decision_note && <><h4>Decision reason</h4><p className="owner-access-text">{item.decision_note}</p><p>{item.decided_at && new Date(item.decided_at).toLocaleString("en-US")}</p></>}
    {admin && item.status === "pending" && <fieldset disabled={busy}><legend>Administrator decision</legend><label>Reason for user<textarea ref={noteInput} aria-invalid={Boolean(noteError)} aria-describedby={`${noteId}-help${noteError ? ` ${noteId}-error` : ""}`} value={note} onChange={event => { setNote(event.target.value); setNoteError(""); setAction(null); }} /></label><p id={`${noteId}-help`}>10–2000 characters excluding leading/trailing spaces. Characters: {noteLength} / 2000</p>{noteError && <p id={`${noteId}-error`} role="alert">{noteError}</p>}{action ? <div><p>{action === "approved" ? "Approving grants the owner role and revokes all existing sessions and API keys for this user. They will need to sign in again." : "Rejecting keeps the customer role. The user will see the reason."}</p><button disabled={noteLength < 10 || noteLength > 2000} onClick={() => void onDecision(action, note.trim())}>Confirm decision</button><button ref={cancel} onClick={() => { restore.current = action; setAction(null); }}>Cancel</button></div> : <><button ref={approve} onClick={() => chooseAction("approved")}>Approve access</button><button ref={reject} onClick={() => chooseAction("rejected")}>Reject request</button></>}</fieldset>}
  </article>;
}
