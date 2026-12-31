import { useEffect, useState } from "react";
import type { OccupancySource } from "./OccupancySources";

export default function CalendarImportFreshness({ source }: { source: OccupancySource }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  const success = source.last_success_at ? Date.parse(source.last_success_at) : NaN;
  let message: string;
  if (source.last_status === "conflict") {
    message = "Review required: the last attempt had a conflict. Previous blocks were kept.";
  } else if (!source.last_success_at) {
    message = "This source has no successful import yet. Fetch the complete calendar and preview dates.";
  } else if (!Number.isFinite(success) || success > now) {
    message = "Import age could not be reliably determined. Refresh sources and check the last import time.";
  } else if (now - success >= 24 * 60 * 60 * 1000) {
    message = "Import is at least 24 hours old. We recommend a fresh preview of the complete calendar.";
  } else {
    message = "Successful import within the last 24 hours.";
  }
  return <div aria-label="Calendar import freshness">
    <p role="status">{message}</p>
    <p>This reflects the age of the last loaded import, not a confirmation of current availability with the other provider. Check auto-sync status in its separate panel.</p>
  </div>;
}
