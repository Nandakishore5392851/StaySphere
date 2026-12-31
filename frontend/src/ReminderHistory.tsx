import { useEffect, useState } from "react";
import { api } from "./api";
import { displayDate } from "./stay-types";

export type ReminderHistoryPage = {
  items: { id: number; kind: "arrival" | "departure" | "rental_viewing" | "sale_viewing"; reference_id: number; scheduled_for: string; created_at: string }[];
  offset: number; has_next: boolean;
};
const labels = { arrival: "Check-in · reservation", departure: "Check-out · reservation", rental_viewing: "Rental viewing · inquiry", sale_viewing: "Purchase viewing · inquiry" };
const timestamp = (value: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value)) + " UTC";

export default function ReminderHistory({ viewing }: { viewing: boolean }) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState<ReminderHistoryPage | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.reminderHistory(viewing, offset, controller.signal).then(value => { if (!controller.signal.aborted) setPage(value); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [open, offset, version, viewing]);
  function load(next: number) { setPage(null); setError(false); setOffset(next); setVersion(value => value + 1); }
  return <section aria-label="Reminder delivery history">
    <button className="ph-outline" aria-expanded={open} onClick={() => { setPage(null); setError(false); setOffset(0); setOpen(value => !value); }}>Reminder delivery history</button>
    {open && <>
      <p>Records confirm reminder creation inside the app. They do not confirm reading, email, or push delivery. They remain even after deleting notifications. Displayed dates are historical; check your reservation or inquiry for the current arrangement.</p>
      {error ? <p role="alert">History could not be loaded. Please try again.</p> : !page ? <p role="status">Loading reminder history…</p> : <>
        {!page.items.length && <p>No recorded reminders on this page.</p>}
        <ul>{page.items.map(item => <li key={item.id}><strong>{labels[item.kind]} #{item.reference_id}</strong><p>Date: {item.kind === "arrival" || item.kind === "departure" ? displayDate(item.scheduled_for) : timestamp(item.scheduled_for)}.</p><p>Created in app: {timestamp(item.created_at)}.</p></li>)}</ul>
      </>}
      <nav aria-label="Reminder history pages"><button disabled={!page || offset === 0} onClick={() => load(Math.max(0, offset - 20))}>Previous 20 reminders</button><button disabled={!page?.has_next} onClick={() => load(offset + 20)}>Next 20 reminders</button></nav>
      <button onClick={() => load(0)}>Refresh reminder history</button>
    </>}
  </section>;
}
