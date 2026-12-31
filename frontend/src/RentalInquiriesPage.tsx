import { useEffect, useState } from "react";
import StayReminderSettings from "./StayReminderSettings";
import CalendarDownloadButton from "./CalendarDownloadButton";
import { viewingCalendar } from "./calendar-export";
import { api, ApiError } from "./api";
import type { SaleInquiry, SaleInquiryPage, RentalInquiry, RentalInquiryPage, RentalUpdate } from "./rental-types";
import { rentalStatus } from "./rental-types";
import { displayDate, stayMoney } from "./stay-types";
import RentalTermsDisplay from "./RentalTermsDisplay";
import RentalConversation from "./RentalConversation";
import RentalAgreements from "./RentalAgreements";
import "./stays.css";
import "./rentals.css";

function InquiryCard({ inquiry, owner, reload }: { inquiry: RentalInquiry | SaleInquiry; owner: boolean; reload: () => void }) {
  const sale = "asking_price_cents" in inquiry;
  const [reply, setReply] = useState(inquiry.owner_reply);
  const [viewing, setViewing] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const active = !["closed", "withdrawn"].includes(inquiry.status);
  async function update(data: Omit<RentalUpdate, "version">) {
    setBusy(true); setError("");
    try { await (sale ? api.updateSaleInquiry : api.updateRentalInquiry)(inquiry.id, { ...data, version: inquiry.version }); reload(); }
    catch (err) { setError(err instanceof ApiError && err.status === 429 ? err.message : err instanceof ApiError && err.status === 409 ? "The inquiry was updated. Refresh the list before making another change." : "Update failed. Check that the time is in the future and try again."); }
    finally { setBusy(false); }
  }
  return <article className="rental-form">
    <div className="stay-row"><span>{rentalStatus[inquiry.status]}</span><span>Inquiry #{inquiry.id}</span></div>
    <h2>{inquiry.title}</h2><p><strong>{stayMoney(sale ? inquiry.asking_price_cents : inquiry.monthly_price_cents, inquiry.currency)}{!sale && " / month"}</strong><br />Listing price at the time the inquiry was sent.</p>
    {!sale && <p>Preferred move-in: {displayDate(inquiry.move_in)} · {inquiry.duration_months} months</p>}
    {!sale && <RentalTermsDisplay terms={inquiry} currency={inquiry.currency} snapshot />}
    <h3>{sale ? "Buyer message" : "Tenant message"}</h3><p className="rental-message">{inquiry.message}</p>
    {inquiry.owner_reply && <><h3>Owner reply</h3><p className="rental-message">{inquiry.owner_reply}</p></>}
    {inquiry.viewing_at && <p><strong>Viewing: {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(inquiry.viewing_at))}</strong><br />Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>}
    {inquiry.status === "viewing_confirmed" && inquiry.viewing_at && <CalendarDownloadButton create={() => viewingCalendar(inquiry, window.location.origin, owner)} />}
    {active && <fieldset disabled={busy}>
      {owner ? <form onSubmit={event => { event.preventDefault(); void update(viewing ? { action: "propose", owner_reply: reply.trim(), viewing_at: new Date(viewing).toISOString() } : { action: "reply", owner_reply: reply.trim() }); }}>
        <label>{sale ? "Reply to buyer" : "Reply to tenant"}<textarea required maxLength={3000} rows={3} value={reply} onChange={event => setReply(event.target.value)} /></label>
        <label>Propose viewing time (optional)<input type="datetime-local" value={viewing} onChange={event => setViewing(event.target.value)} /></label>
        <p>Enter the time in your timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}. Include the meeting place in your reply.</p>
        <button type="submit">{viewing ? "Send viewing proposal" : "Send reply"}</button>
      </form> : inquiry.status === "viewing_proposed" && <div className="rental-actions"><button onClick={() => void update({ action: "confirm" })}>Accept time</button><button onClick={() => void update({ action: "decline" })}>Time doesn't work for me</button></div>}
      <div className="rental-actions">{confirmClose ? <><p>{owner ? "Close this inquiry?" : "Withdraw this inquiry?"} Any viewing arrangement will no longer be active.</p><button onClick={() => void update({ action: owner ? "close" : "withdraw" })}>Confirm</button><button onClick={() => setConfirmClose(false)}>Cancel</button></> : <button onClick={() => setConfirmClose(true)}>{owner ? "Close inquiry" : "Withdraw inquiry"}</button>}</div>
    </fieldset>}
    {busy && <p role="status">Saving…</p>}{error && <p role="alert">{error}</p>}
    <RentalConversation sale={sale} inquiryId={inquiry.id} owner={owner} active={active} unreadCount={inquiry.unread_count} />
    {!sale && <RentalAgreements inquiry={inquiry as RentalInquiry} owner={owner} />}
  </article>;
}

export default function RentalInquiriesPage({ owner = false, sale = false }: { owner?: boolean; sale?: boolean }) {
  const [page, setPage] = useState<RentalInquiryPage | SaleInquiryPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    (sale ? api.saleInquiries : api.rentalInquiries)(owner, offset).then(result => { if (active) { setPage(result); setLoading(false); } }).catch(err => { if (active) { setLoading(false); setError(err instanceof ApiError && [401, 403].includes(err.status) ? "Sign in with an account that has access to these inquiries." : "Inquiries could not be loaded. Please try again."); } });
    return () => { active = false; };
  }, [owner, sale, offset, version]);
  function reload(nextOffset = offset) { setLoading(true); setError(""); setOffset(nextOffset); setVersion(value => value + 1); }
  return <div className="stay-page"><header><a href="/" className="ph-brand">staysphere.</a><a href={owner ? "/owner" : "/account"}>{owner ? "Owner panel" : "My account"}</a></header>
    <main id="main-content" tabIndex={-1}><p className="ph-eyebrow">{sale ? "BUYING & SELLING" : "LONG-TERM RENTALS"}</p><h1>{sale ? owner ? "Property sale inquiries" : "My purchase inquiries" : owner ? "Inquiries for your apartments" : "My rental inquiries"}</h1><p>Viewing arrangements in one place. An inquiry or confirmed viewing does not constitute a reservation or a {sale ? "purchase contract" : "lease agreement"}.</p>
      <nav className="stay-page-nav"><a href="/account/notifications">Notifications</a><a href="/">Find a property</a><a href={sale ? "/sales" : "/rentals"}>My inquiries</a><a href={sale ? "/owner/sales" : "/owner/rentals"}>For owners</a><a href={sale ? "/rentals" : "/sales"}>{sale ? "Rental inquiries" : "Purchase inquiries"}</a><button disabled={loading} onClick={() => reload()}>Refresh inquiries</button></nav>
      {error && <div role="alert"><p>{error}</p><a href="/account">Open account / sign in</a></div>}
      {loading ? <p role="status">Loading inquiries…</p> : !error && page && <><p>Total: {page.total}</p>{page.items.length === 0 && <p>No inquiries to display yet.</p>}<div className="stay-list">{page.items.map(inquiry => <InquiryCard key={`${inquiry.id}-${inquiry.version}`} inquiry={inquiry} owner={owner} reload={reload} />)}</div><nav className="ph-pagination" aria-label="Inquiry pages"><button disabled={offset === 0} onClick={() => reload(Math.max(0, offset - 20))}>Previous</button><button disabled={!page.has_next} onClick={() => reload(offset + 20)}>Next</button></nav></>}
      <StayReminderSettings viewing />
    </main></div>;
}
