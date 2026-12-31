import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { ChargeEvent, RentalAgreement, RentalCharge } from "./rental-agreement-types";
import { displayDate, propertyToday, stayMoney } from "./stay-types";

export default function RentalPaymentPlan({ agreement, owner, token }: { agreement: RentalAgreement; owner: boolean; token: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RentalCharge[] | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<RentalCharge | null>(null);
  const live = useRef(true);
  const working = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (confirm) cancel.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.rentalCharges(agreement.id, controller.signal).then(data => { if (!controller.signal.aborted) setRows(data); }).catch(() => { if (!controller.signal.aborted) setError("Payment schedule could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [agreement.id, open, version]);
  async function record() {
    if (!confirm || working.current || (localStorage.getItem("staysphere_token") ?? "") !== token) return;
    working.current = true; setBusy(true); setError("");
    try {
      const next = await api.recordRentalPayment(agreement.id, confirm.id, confirm.version, !confirm.paid);
      if (live.current) { setRows(previous => previous?.map(row => row.id === next.id ? next : row) ?? null); setConfirm(null); }
    } catch { if (live.current) { setConfirm(null); setError("Record was not confirmed. Refresh the schedule and check status before trying again."); } }
    finally { working.current = false; if (live.current) setBusy(false); }
  }
  return <section aria-label={`Schedule for agreement ${agreement.id}`}>
    <button disabled={busy} aria-expanded={open} onClick={() => { setRows(null); setError(""); setConfirm(null); setOpen(v => !v); }}>Rent and deposit schedule</button>
    {open && <>
      <p>Payments are recorded manually by the owner. This mark is not a bank confirmation; no money is charged through the app.</p>
      {!rows && !error && <p role="status">Loading schedule…</p>}
      {rows && <p>Unrecorded balance: {stayMoney(rows.filter(r => !r.paid && !r.voided_at).reduce((total, row) => total + row.amount_cents, 0), agreement.currency)} (including future rent and deposit; excluding voided items).</p>}
      <ul className="rental-charge-list">{rows?.map(row => <li key={row.id}><strong>{row.sequence === 0 ? "Deposit" : `Rent ${row.sequence}`} · {stayMoney(row.amount_cents, agreement.currency)}</strong><p>Due: {displayDate(row.due_date)}. {row.voided_at ? "Voided rent — early termination confirmed." : row.paid ? "Owner recorded payment." : row.due_date < propertyToday(agreement.timezone) ? "Past due; payment not recorded." : "Payment not recorded."}</p>
        {owner && !row.voided_at && <button disabled={busy || !!error} onClick={() => setConfirm(row)}>{row.paid ? "Correct payment mark" : "Record payment"} — {row.sequence === 0 ? "deposit" : `rent ${row.sequence}`}</button>}
        {confirm?.id === row.id && <fieldset disabled={busy}><legend>{row.paid ? "Remove payment mark? This change stays in history." : "Confirm that the full amount was paid outside the app."}</legend><button onClick={() => void record()}>Confirm record</button><button ref={cancel} onClick={() => setConfirm(null)}>Cancel record</button></fieldset>}
        <ChargeHistory key={`${row.id}:${row.version}`} agreementId={agreement.id} chargeId={row.id} />
      </li>)}</ul>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => { setRows(null); setConfirm(null); setError(""); setVersion(v => v + 1); }}>Refresh rent schedule</button>
    </>}
  </section>;
}

function ChargeHistory({ agreementId, chargeId }: { agreementId: number; chargeId: number }) {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<ChargeEvent[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.rentalChargeEvents(agreementId, chargeId, controller.signal).then(rows => { if (!controller.signal.aborted) setEvents(rows); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [agreementId, chargeId, open]);
  return <div><button aria-expanded={open} onClick={() => { setError(false); setEvents(null); setOpen(v => !v); }}>Record history</button>{open && (error ? <p role="alert">History could not be loaded. Close and reopen to retry.</p> : events ? <><p>Last 20 owner changes.</p>{!events.length && <p>No record changes.</p>}<ul>{events.map(event => <li key={event.id}>{event.paid ? "Payment recorded" : "Payment mark removed"} · {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(event.created_at))} UTC</li>)}</ul></> : <p role="status">Loading history…</p>)}</div>;
}
