import { useRef, useState } from "react";
import { api } from "./api";

export default function OccupancyCalendarExport({ propertyId }: { propertyId: number }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"error" | "started" | null>(null);
  const inFlight = useRef(false);
  async function download() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setStatus(null);
    const session = localStorage.getItem("staysphere_token");
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      const content = await api.occupancyCalendar(propertyId);
      if (localStorage.getItem("staysphere_token") !== session) throw new Error("Session changed");
      url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url; anchor.download = `staysphere-occupancy-${propertyId}.ics`;
      document.body.append(anchor); anchor.click(); setStatus("started");
    } catch { setStatus("error"); }
    finally {
      anchor?.remove();
      if (url) { const value = url; window.setTimeout(() => URL.revokeObjectURL(value), 1000); }
      inFlight.current = false; setBusy(false);
    }
  }
  return <section aria-label="Availability export">
    <h4>Export availability to calendar</h4>
    <p>Download occupied dates for the next 365 days: confirmed stays, blocks, and preparation days for all listings of the same property. Guest data and private reasons are not included.</p>
    <p>This is a one-time snapshot without automatic sync. Changes and cancellations will not update the imported calendar. Empty dates do not guarantee a reservation is allowed.</p>
    <button type="button" className="ph-outline" disabled={busy} onClick={() => void download()}>{busy ? "Preparing export…" : "Download availability (.ics)"}</button>
    {status === "started" && <p role="status">Download started. Save the file and import it into your chosen calendar.</p>}
    {status === "error" && <p role="alert">Export failed. Check your sign-in and try again.</p>}
  </section>;
}
