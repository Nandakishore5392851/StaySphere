import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { AgreementAction, RentalAgreement, RentalCharge, RentalTermination, TerminationInput } from "./rental-agreement-types";
import { displayDate, propertyToday, stayMoney } from "./stay-types";

const labels = { proposed: "Awaiting decision", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };
type Confirmation = { input: TerminationInput } | { row: RentalTermination; action: AgreementAction };

export default function RentalTerminationPanel({ agreement, owner, token, onAccepted }: { agreement: RentalAgreement; owner: boolean; token: string; onAccepted: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RentalTermination[] | null>(null);
  const [charges, setCharges] = useState<RentalCharge[]>([]);
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(crypto.randomUUID());
  const working = useRef(false);
  const live = useRef(true);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (confirmation) cancel.current?.focus(); }, [confirmation]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    Promise.all([api.rentalTerminations(agreement.id, offset, controller.signal), api.rentalCharges(agreement.id, controller.signal)])
      .then(([history, plan]) => { if (!controller.signal.aborted) { setRows(history); setCharges(plan); } })
      .catch(() => { if (!controller.signal.aborted) setError("Data could not be loaded. Refresh lease termination."); });
    return () => controller.abort();
  }, [agreement.id, open, offset, refresh]);
  const affected = (date: string) => charges.filter(c => c.sequence > 0 && c.due_date >= date && !c.voided_at);
  const dates = charges.filter(c => c.sequence > 1 && c.due_date >= propertyToday(agreement.timezone) && !c.voided_at && !affected(c.due_date).some(row => row.paid));
  function reload(next = offset) { setError(""); setRows(null); setCharges([]); setConfirmation(null); setOffset(next); setRefresh(v => v + 1); }
  async function submit() {
    if (!confirmation || working.current || (localStorage.getItem("staysphere_token") ?? "") !== token) return;
    working.current = true; setBusy(true); setError("");
    try {
      if ("input" in confirmation) await api.proposeRentalTermination(agreement.id, confirmation.input);
      else await api.decideRentalTermination(agreement.id, confirmation.row.id, confirmation.row.version, confirmation.action);
      if (live.current && (localStorage.getItem("staysphere_token") ?? "") === token) {
        if ("action" in confirmation && confirmation.action === "accept") onAccepted();
        else { setEnd(""); setNotes(""); request.current = crypto.randomUUID(); reload(0); }
      }
    } catch { if (live.current) { setConfirmation(null); setError("Change was not confirmed. Check payments, date, and account verification. Refresh lease termination before retrying."); } }
    finally { working.current = false; if (live.current) setBusy(false); }
  }
  function consequences(date: string) {
    const items = affected(date);
    return <p>Starting {displayDate(date)} (date excluded), {items.length} rent item(s) totaling {stayMoney(items.reduce((sum, c) => sum + c.amount_cents, 0), agreement.currency)} will be voided. Earlier rent and the deposit remain recorded. No automatic refund is issued.</p>;
  }
  return <section aria-label={`Termination of agreement ${agreement.id}`}>
    <button disabled={busy} aria-expanded={open} onClick={() => { reload(0); setOpen(v => !v); }}>Early lease termination</button>
    {open && <>
      <p>The owner proposes, and the tenant confirms. A proposal alone does not change the lease. Termination is possible at the start of an upcoming monthly period before the original end. Already recorded future payments block confirmation. This does not change the short-stay calendar.</p>
      {!rows && !error && <p role="status">Loading termination proposals…</p>}
      {rows?.length === 0 && <p>No termination proposals on this page.</p>}
      {rows?.map(row => <article key={row.id} className="rental-agreement-card">
        <h5>Termination #{row.id} · {labels[row.status]}</h5>
        <p>Proposed end: {displayDate(row.end_date)}.</p><p className="agreement-note">{row.notes}</p>
        <p>Proposed: {new Date(row.created_at).toISOString()} {row.decided_at && `· Decision: ${new Date(row.decided_at).toISOString()}`}</p>
        {row.status === "proposed" && <>
          {consequences(row.end_date)}
          <button disabled={busy || !!error || !!confirmation} onClick={() => setConfirmation({ row, action: owner ? "withdraw" : "accept" })}>{owner ? "Withdraw termination proposal" : "Accept early termination"}</button>
          {!owner && <button disabled={busy || !!error || !!confirmation} onClick={() => setConfirmation({ row, action: "decline" })}>Decline early termination</button>}
        </>}
      </article>)}
      {owner && rows && offset === 0 && !agreement.terminated_on && !rows.some(row => ["accepted", "proposed"].includes(row.status)) && <form onSubmit={event => { event.preventDefault(); if (dates.some(c => c.due_date === end) && notes.trim()) setConfirmation({ input: { request_id: request.current, version: agreement.version, end_date: end, notes: notes.trim() } }); }}>
        <fieldset disabled={busy || !!error || !!confirmation}><legend>Propose early termination</legend>
          {!dates.length ? <p>No available monthly date without future recorded payments.</p> : <>
            <label>New end date<select required value={end} onChange={event => { setEnd(event.target.value); request.current = crypto.randomUUID(); }}><option value="">Select date</option>{dates.map(c => <option key={c.id} value={c.due_date}>{displayDate(c.due_date)}</option>)}</select></label>
            <label>Reason and agreed notes<textarea required maxLength={2000} value={notes} onChange={event => { setNotes(event.target.value); request.current = crypto.randomUUID(); }} /></label>
            {end && consequences(end)}<button type="submit">Review termination proposal</button>
          </>}
        </fieldset>
      </form>}
      {confirmation && <fieldset disabled={busy}><legend>{"input" in confirmation ? "Confirm sending proposal to tenant" : confirmation.action === "accept" ? "Confirm early end and voiding the listed rent items" : "Confirm decision on proposal"}</legend>
        {("input" in confirmation || confirmation.action === "accept") && consequences("input" in confirmation ? confirmation.input.end_date : confirmation.row.end_date)}
        <button onClick={() => void submit()}>Confirm termination decision</button><button ref={cancel} onClick={() => setConfirmation(null)}>Cancel this decision</button>
      </fieldset>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => reload()}>Refresh lease termination</button>
      <nav aria-label="Termination history"><button disabled={busy || !rows || offset === 0} onClick={() => reload(Math.max(0, offset - 10))}>Newer termination proposals</button><button disabled={busy || rows?.length !== 10} onClick={() => reload(offset + 10)}>Older termination proposals</button></nav>
    </>}
  </section>;
}
