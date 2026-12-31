import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyReview } from "./property-review-types";

export default function StayReview({ stayId }: { stayId: number }) {
  const fieldId = useId();
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [review, setReview] = useState<PropertyReview | null>(null);
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const inFlight = useRef(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.stayReview(stayId, controller.signal).then(value => { if (!controller.signal.aborted) { setReview(value); setLoaded(true); } }).catch(() => { if (!controller.signal.aborted) setError("Review could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [stayId, open, retry]);
  function refresh() { setLoaded(false); setError(""); setRetry(value => value + 1); }
  async function submit() {
    if (inFlight.current) return;
    setError("");
    const length = Array.from(comment.trim()).length;
    if (length < 10 || length > 2000) {
      setInvalid(true); commentInput.current?.focus(); return;
    }
    setInvalid(false);
    inFlight.current = true; setBusy(true); setError("");
    try { setReview(await api.createPropertyReview(stayId, { rating: Number(rating), comment: comment.trim() })); }
    catch (err) { setError(err instanceof ApiError && err.status === 409 ? "This stay already has a review. Refresh to view it." : err instanceof ApiError && [400, 404, 422].includes(err.status) ? "Check your rating and comment. Reviews are available only to the guest from the day after check-out." : "Confirmation was not received. Try again; the same comment will not create a duplicate."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <section className="property-reviews" aria-label={`My review for stay ${stayId}`}>
    <button className="ph-outline" disabled={busy} aria-expanded={open} onClick={() => { if (!open) refresh(); setOpen(!open); }}>{open ? "Close review" : "Rate stay / my review"}</button>
    {open && <>
      {error && <p role="alert">{error} <button disabled={busy} onClick={refresh}>Refresh review</button></p>}
      {!loaded ? !error && <p role="status">Loading review…</p> : review ? <div className="property-review" role="status"><strong>Your rating: {review.rating} / 5</strong><p className="ph-description">{review.comment}</p></div> : <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        <p>One review per stay. Your rating and comment are public without your name, email, or stay dates. Published reviews cannot be edited here.</p>
        <fieldset disabled={busy}>
          <label>Rating<select required value={rating} onChange={event => setRating(event.target.value)}><option value="">Select a rating</option>{[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></label>
          <label htmlFor={`${fieldId}-comment`}>Comment</label><textarea id={`${fieldId}-comment`} ref={commentInput} aria-required="true" aria-invalid={invalid} aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ""}`} rows={4} value={comment} onChange={event => { setComment(event.target.value); setInvalid(false); }} />
          <p id={`${fieldId}-hint`}>10–2000 characters excluding leading/trailing spaces. Entered: {Array.from(comment.trim()).length}/2000.</p>
          {invalid && <p id={`${fieldId}-error`} role="alert">Enter a comment between 10 and 2000 characters, excluding leading and trailing spaces.</p>}
          <button className="ph-primary" disabled={busy}>{busy ? "Publishing…" : "Publish review"}</button>
        </fieldset>
      </form>}
    </>}
  </section>;
}
