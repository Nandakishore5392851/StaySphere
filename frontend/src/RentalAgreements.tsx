import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import type { RentalInquiry } from "./rental-types";
import type { AgreementAction, AgreementInput, RentalAgreement } from "./rental-agreement-types";
import { displayDate, stayMoney } from "./stay-types";
import RentalPaymentPlan from "./RentalPaymentPlan";
import RentalTerminationPanel from "./RentalTerminationPanel";
import "./rental-agreements.css";

const snapshot = () => localStorage.getItem("staysphere_token") ?? "";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}
const statuses = { proposed: "Proposed", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };
export default function RentalAgreements(props: { inquiry: RentalInquiry; owner: boolean }) {
  const token = useSyncExternalStore(subscribe, snapshot);
  return <Panel key={`${props.inquiry.id}:${token}`} {...props} token={token} />;
}

function Panel({ inquiry, owner, token }: { inquiry: RentalInquiry; owner: boolean; token: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RentalAgreement[] | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ row: RentalAgreement; action: AgreementAction } | null>(null);
  const live = useRef(true);
  const working = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (confirm) cancel.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.rentalAgreements(inquiry.id, offset, controller.signal).then(data => { if (!controller.signal.aborted) setRows(data); }).catch(() => { if (!controller.signal.aborted) setError("Agreements could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [open, inquiry.id, offset, version]);
  function reload(next = offset) { setError(""); setRows(null); setConfirm(null); setOffset(next); setVersion(v => v + 1); }
  async function mutate(input?: AgreementInput) {
    if (working.current || snapshot() !== token) return;
    working.current = true; setBusy(true); setError("");
    try {
      if (input) await api.proposeRentalAgreement(inquiry.id, input);
      else if (confirm) await api.decideRentalAgreement(confirm.row.id, confirm.row.version, confirm.action);
      if (live.current && snapshot() === token) reload(0);
    } catch { if (live.current) { setConfirm(null); setError("Change was not confirmed. Check email verification, dates, and existing agreements, then refresh before retrying."); } }
    finally { working.current = false; if (live.current) setBusy(false); }
  }
  const active = !["closed", "withdrawn"].includes(inquiry.status);
  return <section className="rental-agreements" aria-label="Long-term rental agreement">
    <button disabled={busy} aria-expanded={open} onClick={() => { setRows(null); setError(""); setConfirm(null); setOffset(0); setOpen(v => !v); }}>Rental agreement and rent</button>
    {open && <>
      <p>Proposing and accepting terms in the app serves as a shared record of the agreement. It does not create an electronic signature or payment. The agreement does not block the short-stay calendar.</p>
      <p>Accepting creates a monthly schedule starting from the start date, plus a separate deposit. Early termination requires an owner proposal and tenant confirmation. Arrange other changes directly.</p>
      {!rows && !error && <p role="status">Loading agreements…</p>}
      {rows?.length === 0 && <p>No agreements on this page.</p>}
      {rows?.map(row => <div className="rental-agreement-card" key={row.id}>
        <h4>Agreement #{row.id} · {statuses[row.status]}</h4>
        <p>{displayDate(row.start_date)} — {displayDate(row.end_date)} (end date excluded), {row.months} months.</p>
        <p>Monthly rent: <strong>{stayMoney(row.monthly_cents, row.currency)}</strong>. Deposit: {stayMoney(row.deposit_cents, row.currency)}.</p>
        <p>Original total rent: {stayMoney(row.monthly_cents * row.months, row.currency)}. Deposit is tracked separately; deposit refunds are not included.</p>
        {row.terminated_on && <p role="status">Agreed early termination: {displayDate(row.terminated_on)} (date excluded). Voided future rent items are shown in the schedule.</p>}
        {row.notes && <p className="agreement-note">{row.notes}</p>}
        {row.status === "proposed" && <div><button disabled={busy || !!error} onClick={() => setConfirm({ row, action: owner ? "withdraw" : "accept" })}>{owner ? "Withdraw rental proposal" : "Accept rental terms"}</button>{!owner && <button disabled={busy || !!error} onClick={() => setConfirm({ row, action: "decline" })}>Decline rental proposal</button>}</div>}
        {confirm?.row.id === row.id && <fieldset disabled={busy}><legend>{confirm.action === "accept" ? "Confirm the shown terms and rent schedule" : "Confirm proposal change"}</legend><button onClick={() => void mutate()}>Confirm rental decision</button><button ref={cancel} onClick={() => setConfirm(null)}>Cancel decision</button></fieldset>}
        {row.status === "accepted" && <><RentalPaymentPlan key={`${row.id}:${row.version}`} agreement={row} owner={owner} token={token} /><RentalTerminationPanel agreement={row} owner={owner} token={token} onAccepted={() => reload()} /></>}
      </div>)}
      {owner && active && offset === 0 && rows && !rows.some(r => ["proposed", "accepted"].includes(r.status)) && <Proposal inquiry={inquiry} disabled={busy || !!error} onSubmit={data => void mutate(data)} />}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => reload()}>Refresh agreements</button>
      <nav aria-label="Agreement pages"><button disabled={busy || !rows || offset === 0} onClick={() => reload(Math.max(0, offset - 10))}>Previous 10 agreements</button><button disabled={busy || rows?.length !== 10} onClick={() => reload(offset + 10)}>Next 10 agreements</button></nav>
    </>}
  </section>;
}

function Proposal({ inquiry, disabled, onSubmit }: { inquiry: RentalInquiry; disabled: boolean; onSubmit: (data: AgreementInput) => void }) {
  const [start, setStart] = useState(inquiry.move_in);
  const [months, setMonths] = useState(String(inquiry.duration_months));
  const [rent, setRent] = useState((inquiry.monthly_price_cents / 100).toFixed(2));
  const [deposit, setDeposit] = useState(((inquiry.deposit_cents ?? 0) / 100).toFixed(2));
  const [notes, setNotes] = useState("");
  const request = useRef(crypto.randomUUID());
  function changed() { request.current = crypto.randomUUID(); }
  function cents(value: string) { const [whole, decimal = ""] = value.replace(",", ".").split("."); return Number(whole) * 100 + Number(decimal.padEnd(2, "0")); }
  return <form onChange={changed} onSubmit={event => { event.preventDefault(); onSubmit({ request_id: request.current, start_date: start, months: Number(months), monthly_cents: cents(rent), deposit_cents: cents(deposit), notes: notes.trim() }); }}>
    <fieldset disabled={disabled}><legend>New rental proposal ({inquiry.currency})</legend>
      <label>Lease start<input type="date" required value={start} onChange={event => setStart(event.target.value)} /></label>
      <label>Duration in months<input type="number" min="1" max="120" step="1" required value={months} onChange={event => setMonths(event.target.value)} /></label>
      <label>Monthly rent<input inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" maxLength={14} required value={rent} onChange={event => setRent(event.target.value)} /></label>
      <label>Deposit<input inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" maxLength={14} required value={deposit} onChange={event => setDeposit(event.target.value)} /></label>
      <label>Agreement notes<textarea maxLength={2000} rows={3} value={notes} onChange={event => setNotes(event.target.value)} /></label>
      <p>Each rent payment is due at the start of its rental month. If the date does not exist in a month, the last day of that month is used. Utilities are not included in this schedule.</p>
      <button type="submit">Send rental proposal</button>
    </fieldset>
  </form>;
}
