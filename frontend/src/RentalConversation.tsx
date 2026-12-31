import { useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { RentalMessage, RentalMessagePage } from "./rental-types";

const eventLabels: Record<RentalMessage["kind"], string> = {
  message: "", legacy_reply: "Earlier owner reply",
  propose: "Viewing time proposed", confirm: "Viewing time accepted",
  decline: "Viewing time declined", close: "Inquiry closed", withdraw: "Inquiry withdrawn",
};
function dateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function RentalConversation({ inquiryId, owner, active, unreadCount = 0, sale = false }: { inquiryId: number; owner: boolean; active: boolean; unreadCount?: number; sale?: boolean }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<RentalMessagePage | null>(null);
  const [unread, setUnread] = useState(unreadCount);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef<{ body: string; id: string } | null>(null);
  const role = owner ? "owner" : sale ? "buyer" : "tenant";
  const unreadShown = page?.items.filter(message => message.sender !== role && !message.read_at).map(message => message.id) ?? [];

  async function load(beforeId?: number) {
    setBusy(true); setError("");
    try { const result = await (sale ? api.saleMessages : api.rentalMessages)(inquiryId, beforeId); setPage(result); setUnread(result.unread_count); }
    catch { setError("Conversation could not be loaded. Please try again."); }
    finally { setBusy(false); }
  }
  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true); setError(""); setNotice("");
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
    try {
      await (sale ? api.sendSaleMessage : api.sendRentalMessage)(inquiryId, body, request.current.id);
      setDraft(""); request.current = null; setNotice("Message sent.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? err.message : err instanceof ApiError && err.status === 409 ? "Message was not sent. The inquiry may be closed; refresh inquiries to check status." : "Sending failed. Your message is preserved in the form; please try again.");
    } finally { setBusy(false); }
  }
  async function markRead() {
    setBusy(true); setError("");
    try {
      const result = await (sale ? api.readSaleMessages : api.readRentalMessages)(inquiryId, unreadShown);
      setUnread(result.unread_count);
      setPage(current => current ? { ...current, items: current.items.map(message => unreadShown.includes(message.id) ? { ...message, read_at: new Date().toISOString() } : message) } : current);
    } catch { setError("Messages could not be marked as read. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="rental-conversation" aria-label={`Conversation for inquiry ${inquiryId}`}>
    <button type="button" className="rental-conversation-toggle" aria-expanded={open} aria-controls={`conversation-${inquiryId}`} disabled={busy} onClick={() => { setOpen(!open); if (!open) void load(); }}>
      {open ? "Hide conversation" : "Open conversation"}{unread > 0 && <span className="rental-unread">{unread} unread</span>}
    </button>
    {open && <div id={`conversation-${inquiryId}`}>
      <div className="rental-actions"><button type="button" disabled={busy} onClick={() => void load()}>Latest messages / refresh</button>{page?.has_more && <button type="button" disabled={busy} onClick={() => void load(page.next_before_id ?? undefined)}>Older messages</button>}</div>
      <p className="rental-conversation-note">Private conversation between the {sale ? "buyer" : "tenant"} and owner. Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
      {page && <ol className="rental-conversation-messages" aria-label="Conversation history">{page.items.map(message => <li key={message.id} className={message.sender === role ? "is-mine" : ""}>
        <div className="rental-message-meta"><strong>{message.sender === role ? "You" : message.sender === "owner" ? "Owner" : sale ? "Buyer" : "Tenant"}</strong>{message.created_at && <time dateTime={message.created_at}>{dateTime(message.created_at)}</time>}</div>
        {eventLabels[message.kind] && <p className="rental-event-label">{eventLabels[message.kind]}</p>}
        {message.body && <p className="rental-message">{message.body}</p>}
        {message.viewing_at && <p>Proposed viewing: {dateTime(message.viewing_at)}</p>}
        {message.kind === "legacy_reply" && <small>The date of the earlier reply was not recorded.</small>}
        {message.sender !== role && !message.read_at && <small className="rental-unread-label">Unread</small>}
      </li>)}</ol>}
      {page?.items.length === 0 && <p>No messages yet.</p>}
      {unreadShown.length > 0 && <button type="button" disabled={busy} onClick={() => void markRead()}>Mark shown messages as read</button>}
      {active ? <form onSubmit={event => { event.preventDefault(); void send(); }}><fieldset disabled={busy}>
        <label>New message<textarea required maxLength={3000} rows={3} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write a question or viewing arrangement…" /></label>
        <button type="submit" disabled={!draft.trim()}>Send message</button>
      </fieldset></form> : <p>This inquiry is closed. Conversation history remains available.</p>}
      {busy && <p role="status">Loading…</p>}{notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    </div>}
  </section>;
}
