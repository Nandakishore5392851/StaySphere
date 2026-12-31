import NightlyPriceBreakdown from "./NightlyPriceBreakdown";
import SeasonalRateSummary from "./SeasonalRateSummary";
import StayTimes from "./StayTimes";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyListing } from "./property-types";
import type { Stay, StayCalendar, StayQuote, StayDates } from "./stay-types";
import { displayDate, propertyToday, shiftDate, stayMoney } from "./stay-types";
import "./stays.css";

export default function StayBooking({ property, initialDates }: { property: PropertyListing; initialDates?: StayDates }) {
  const timezone = property.timezone ?? "Europe/Paris";
  const today = propertyToday(timezone);
  const minimum = property.minimum_nights ?? 1;
  const maximum = property.maximum_nights ?? 90;
  const notice = property.advance_notice_days ?? 1;
  const bookingEnd = shiftDate(today, property.booking_window_days ?? 365);
  const bookingStart = shiftDate(today, notice);
  const [arrival, setArrival] = useState(initialDates?.check_in ?? bookingStart);
  const [departure, setDeparture] = useState(initialDates?.check_out ?? shiftDate(today, notice + minimum));
  const [guests, setGuests] = useState(initialDates?.guests ?? 1);
  const [month, setMonth] = useState((initialDates?.check_in ?? today).slice(0, 7));
  const [calendar, setCalendar] = useState<StayCalendar | null>(null);
  const [calendarError, setCalendarError] = useState(false);
  const [calendarVersion, setCalendarVersion] = useState(0);
  const [quote, setQuote] = useState<StayQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reservation, setReservation] = useState<Stay | null>(null);
  const requestId = useRef("");
  const start = `${month}-01`;
  const endDate = new Date(`${start}T12:00:00Z`);
  endDate.setUTCMonth(endDate.getUTCMonth() + 1);
  const end = endDate.toISOString().slice(0, 10);

  useEffect(() => {
    const controller = new AbortController();
    api.stayCalendar(property.id, start, end, controller.signal).then(value => {
      if (!controller.signal.aborted) { setCalendar(value); setCalendarError(false); }
    }).catch(() => { if (!controller.signal.aborted) setCalendarError(true); });
    return () => controller.abort();
  }, [property.id, start, end, calendarVersion]);

  function invalidate() { setQuote(null); setError(""); setNeedsLogin(false); }
  function reloadCalendar() { setCalendar(null); setCalendarError(false); setCalendarVersion(value => value + 1); }
  function moveMonth(delta: number) {
    const date = new Date(`${start}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + delta);
    setCalendar(null); setCalendarError(false); setMonth(date.toISOString().slice(0, 7));
  }
  async function checkPrice() {
    setBusy(true); invalidate();
    try {
      const next = await api.stayQuote(property.id, { check_in: arrival, check_out: departure, guests });
      requestId.current = crypto.randomUUID(); setQuote(next);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "The selected dates are unavailable. Please choose different dates." : "Check failed. Verify your dates, minimum stay, and guest count, then try again.");
      reloadCalendar();
    } finally { setBusy(false); }
  }
  async function reserve() {
    if (!quote || busy) return;
    setBusy(true); setError("");
    try {
      setReservation(await api.createStay(property.id, { check_in: arrival, check_out: departure, guests, request_id: requestId.current, expected_total_cents: quote.total_cents, expected_currency: quote.currency, expected_check_in_time: quote.check_in_time ?? null, expected_check_out_time: quote.check_out_time ?? null, expected_timezone: quote.timezone, ...(quote.nightly_prices ? { expected_nightly_prices: quote.nightly_prices } : {}) }));
      reloadCalendar();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { setNeedsLogin(true); setError("Sign in to your account to confirm the reservation."); }
      else if (err instanceof ApiError && [400, 404, 409, 422].includes(err.status)) { setQuote(null); setError("Availability or terms have changed. Recheck the price and dates."); reloadCalendar(); }
      else setError("Confirmation was not received. Try again with the same dates; retrying will not create a duplicate reservation.");
    } finally { setBusy(false); }
  }

  if (reservation) return <section className="stay-success" role="status"><h4>{reservation.status === "cancelled" ? "Reservation cancelled" : "Reservation confirmed"} · #{reservation.id}</h4><p>{displayDate(reservation.check_in)} — {displayDate(reservation.check_out)}</p><p>{stayMoney(reservation.total_cents, reservation.currency)} · Pay at the property</p><StayTimes {...reservation} /><NightlyPriceBreakdown prices={reservation.nightly_prices} currency={reservation.currency} /><a href="/stays">View your stays ↗</a></section>;

  const days = Array.from({ length: Math.round((Date.parse(end) - Date.parse(start)) / 86400000) }, (_, i) => shiftDate(start, i));
  const weekday = (new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7;
  return <section className="stay-booking" aria-label={`Reservation: ${property.title}`}>
    <h4>Book entire apartment</h4>
    <p>Preparation gap between stays: {calendar?.preparation_days ?? property.preparation_days ?? 0} days. The calendar also shows preparation days as unavailable.</p>
    <p>Up to {property.max_guests ?? 2} guests · Minimum {minimum} nights · Maximum {maximum} nights</p>
    <SeasonalRateSummary rates={property.seasonal_rates} currency={property.currency} />
    <div className="stay-month"><button type="button" aria-label="Previous month" disabled={month <= today.slice(0, 7)} onClick={() => moveMonth(-1)}>‹</button><strong>{new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${start}T12:00:00Z`))}</strong><button type="button" aria-label="Next month" disabled={month >= bookingEnd.slice(0, 7)} onClick={() => moveMonth(1)}>›</button></div>
    {calendarError ? <p role="alert">Calendar is unavailable. <button type="button" onClick={reloadCalendar}>Try again</button></p> : !calendar ? <p role="status">Loading calendar…</p> : <><div className="stay-calendar" aria-label="Occupied nights calendar">{["M", "T", "W", "T", "F", "S", "S"].map((day, i) => <small key={i} aria-hidden="true">{day}</small>)}{Array.from({ length: weekday }, (_, i) => <span key={`blank-${i}`} />)}{days.map(day => {
      const occupied = calendar.occupied.some(range => range.check_in <= day && day < range.check_out);
      const past = day < bookingStart || day >= bookingEnd;
      return <span key={day} className={occupied ? "occupied" : past ? "past" : ""} aria-label={`${displayDate(day)}: ${occupied ? "occupied" : past ? "check-in unavailable" : "available night"}`}>{Number(day.slice(-2))}</span>;
    })}</div><p className="stay-legend">Crossed out = occupied night. Check-out date does not occupy the following night.</p></>}
    <form onSubmit={event => { event.preventDefault(); checkPrice(); }}>
      <fieldset disabled={busy}>
        <label>Check-in<input type="date" required value={arrival} min={bookingStart} max={shiftDate(bookingEnd, -minimum)} onChange={event => { setArrival(event.target.value); invalidate(); }} /></label>
        <label>Check-out<input type="date" required value={departure} min={arrival ? shiftDate(arrival, minimum) : shiftDate(bookingStart, minimum)} max={arrival && shiftDate(arrival, maximum) < bookingEnd ? shiftDate(arrival, maximum) : bookingEnd} onChange={event => { setDeparture(event.target.value); invalidate(); }} /></label>
        <label>Guests<input type="number" required min={1} max={property.max_guests ?? 2} value={guests} onChange={event => { setGuests(Number(event.target.value)); invalidate(); }} /></label>
        <button className="ph-outline" type="submit">{busy ? "Checking…" : "Check availability and price"}</button>
      </fieldset>
    </form>
    <p className="stay-legend">Dates apply in {timezone}. Check-in from {displayDate(bookingStart)}, check-out no later than {displayDate(bookingEnd)}. Stays up to {maximum} nights.</p>
    {error && <p role="alert">{error} {needsLogin && <a href="/account">Sign in ↗</a>}</p>}
    {quote && <div className="stay-quote"><StayTimes {...quote} />{quote.nightly_prices?.length ? <NightlyPriceBreakdown prices={quote.nightly_prices} currency={quote.currency} /> : <p>{quote.nights} nights × {stayMoney(quote.nightly_rate_cents, quote.currency)}</p>}<strong>Total {stayMoney(quote.total_cents, quote.currency)}</strong><p>Pay at the property. Nothing is charged now. Free cancellation before the arrival date.</p><button className="ph-primary" type="button" disabled={busy} onClick={reserve}>{busy ? "Confirming…" : "Confirm reservation"}</button></div>}
  </section>;
}
