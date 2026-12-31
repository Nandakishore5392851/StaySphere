import { useState } from "react";
import type { CalendarDownload } from "./calendar-export";

export default function CalendarDownloadButton({ create }: { create: () => CalendarDownload | null }) {
  const [result, setResult] = useState<"started" | "unavailable" | "error" | null>(null);
  function download() {
    setResult(null);
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      const file = create();
      if (!file) { setResult("unavailable"); return; }
      url = URL.createObjectURL(new Blob([file.contents], { type: "text/calendar;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url; anchor.download = file.filename;
      document.body.append(anchor); anchor.click();
      setResult("started");
    } catch { setResult("error"); }
    finally {
      anchor?.remove();
      if (url) { const downloadUrl = url; window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000); }
    }
  }
  return <div className="calendar-download">
    <button type="button" className="ph-outline" onClick={download}>Add to calendar (.ics)</button>
    <p>The downloaded event does not update automatically. After any change or cancellation, update your calendar too.</p>
    {result === "started" && <p role="status">Calendar file download started. Open the .ics file in your calendar to add the event.</p>}
    {result === "unavailable" && <p role="alert">This event is currently unavailable for calendar export. Refresh and check that it is confirmed.</p>}
    {result === "error" && <p role="alert">Download failed. Please try again.</p>}
  </div>;
}
