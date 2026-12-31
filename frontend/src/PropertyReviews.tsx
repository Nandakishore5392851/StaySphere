import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { PropertyReviewPage, PropertyReviewSummary } from "./property-review-types";

export default function PropertyReviews({ propertyId }: { propertyId: number }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<PropertyReviewPage | null>(null);
  const [summary, setSummary] = useState<PropertyReviewSummary | null>(null);
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  const [recovered, setRecovered] = useState(false);
  useEffect(() => {
    if (open && (page || error) && focusResults.current) {
      heading.current?.focus();
      focusResults.current = false;
    }
  }, [open, page, error]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.propertyReviews(propertyId, offset, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (offset > 0 && value.items.length === 0) {
        setRecovered(true); setOffset(0); return;
      }
      setPage(value);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [propertyId, offset, open, retry]);
  useEffect(() => {
    if (!open || !page || page.total < 3) return;
    const controller = new AbortController();
    api.propertyReviewSummary(propertyId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setSummary(value); })
      .catch(() => { if (!controller.signal.aborted) setSummary(null); });
    return () => controller.abort();
  }, [open, page, propertyId]);
  function refresh(next = offset) { focusResults.current = true; setRecovered(false); setPage(null); setSummary(null); setError(false); setOffset(next); setRetry(value => value + 1); }
  return <section className="property-reviews" aria-label="Guest reviews">
    <button className="ph-outline" aria-expanded={open} onClick={() => { if (!open) refresh(); setOpen(!open); }}>{open ? "Hide reviews" : "Show guest reviews"}</button>
    {open && <><h3 ref={heading} tabIndex={-1}>Guest experiences</h3><p>Reviews are tied to confirmed reservations after the check-out date.</p>
      {recovered && page && <p role="status">The previous page no longer has reviews. Showing the first page.</p>}
      {error ? <p role="alert">Reviews could not be loaded. <button onClick={() => refresh()}>Try again</button></p> : !page ? <p role="status">Loading reviews…</p> : <>
        <p>{page.total ? `Average rating: ${page.average_rating?.toLocaleString("en-US", { maximumFractionDigits: 2 })} / 5 · Reviews: ${page.total}` : "No reviews yet."}</p>
        {page.total >= 3 && summary?.property_id === propertyId && summary.status === "ready" && summary.summary && (
          <aside className="property-review-summary" aria-label="AI Review Summary">
            <strong>AI Review Summary</strong>
            <p>{summary.summary}</p>
            {summary.pros.length > 0 && (
              <ul>{summary.pros.map((item, idx) => <li key={`pro-${idx}`}>+ {item}</li>)}</ul>
            )}
            {summary.cons.length > 0 && (
              <ul>{summary.cons.map((item, idx) => <li key={`con-${idx}`}>- {item}</li>)}</ul>
            )}
          </aside>
        )}
        {page.items.map(review => <article key={review.id} className="property-review"><strong>{review.rating} / 5 · Confirmed reservation</strong><p className="ph-description">{review.comment}</p></article>)}
        <nav className="ph-pagination" aria-label="Review pages"><button className="ph-outline" disabled={offset === 0} onClick={() => refresh(Math.max(0, offset - 10))}>Previous reviews</button><button className="ph-outline" disabled={!page.has_next} onClick={() => refresh(offset + 10)}>Next reviews</button></nav>
      </>}
    </>}
  </section>;
}
