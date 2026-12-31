import { Link } from "react-router-dom";
import "./help-page.css";

export default function HelpPage() {
  return <div className="help-page">
    <header><Link to="/" className="ph-brand">staysphere.</Link><Link to="/account">My account</Link></header>
    <main id="main-content" tabIndex={-1}>
      <p className="ph-eyebrow">STAYSPHERE GUIDE</p>
      <h1>How does StaySphere work?</h1>
      <p className="help-intro">Find a vacation stay, a long-term rental apartment, or a property to buy. Each listing type has its own arrangement flow.</p>
      <nav aria-label="Guide topics"><a href="#boravci">Stays & payment</a><a href="#najam">Rentals & sales</a><a href="#vlasnici">For owners</a><a href="#pomoc">Account & listing reports</a></nav>

      <section id="boravci" aria-labelledby="stays-help-title">
        <h2 id="stays-help-title">Stays & payment</h2>
        <ol><li>On a short-stay listing, choose your check-in, check-out, and number of guests.</li><li>Request a quote and review the total price, currency, and check-in/check-out times.</li><li>Sign in and confirm your reservation. A verified email address is required for new bookings.</li></ol>
        <p><strong>Payment is made on site.</strong> StaySphere does not currently charge online for stays or deposits. Your booking is confirmed immediately if the dates are still available; a quote alone does not hold the dates.</p>
        <details><summary>How do I cancel or change dates?</summary><p>In “My stays,” you can cancel a stay free of charge before the check-in date, according to the property’s time zone. Check the available actions on your reservation.</p><p>For different dates, send a modification request with a new quote. The existing reservation stays active until the owner approves the change.</p></details>
        <Link to="/stays">Open my stays</Link>
      </section>

      <section id="najam" aria-labelledby="inquiries-help-title">
        <h2 id="inquiries-help-title">Long-term rentals & sales</h2>
        <p>Send an inquiry to the owner from the listing page. For rentals, include your preferred move-in date, duration, and message; for sales, write what you are interested in. A signed-in account and verified email address are required.</p>
        <details><summary>Does sending an inquiry reserve the apartment?</summary><p>An inquiry starts a conversation with the owner; it does not reserve the property or initiate payment. StaySphere does not collect monthly rent or deposits, execute lease agreements, or handle property sales.</p></details>
        <details><summary>How do I schedule a viewing and track replies?</summary><p>Replies and viewing proposals appear in your inquiries. Check the date, time, and displayed time zone before confirming. Notifications for these arrangements are available in the app; do not rely on email or push notifications.</p></details>
        <div className="help-links"><Link to="/rentals">My rental inquiries</Link><Link to="/sales">My purchase inquiries</Link><Link to="/account/notifications">Notifications</Link></div>
      </section>

      <section id="vlasnici" aria-labelledby="owners-help-title">
        <h2 id="owners-help-title">Publishing listings</h2>
        <p>Standard registration creates a user account. After verifying your email address, submit a request for owner access. An administrator reviews the request and provides a decision with a reason. Once approved, sign in again: old sessions and API keys become invalid.</p>
        <p><Link to="/owner-access">Request owner access or check decision</Link></p>
        <p>With approved access, enter property details, listing type, price, and photos in the owner dashboard. Check the listing preview and choose to publish. Drafts are not visible in public listings.</p>
        <details><summary>What if a listing is unpublished or suspended?</summary><p>An unpublished listing does not appear in public search results. For a suspended listing, review the moderation reason and the re-review option available in the owner dashboard. Suspension itself does not cancel existing reservations.</p></details>
        <Link to="/owner">Open owner dashboard</Link>
      </section>

      <section id="pomoc" aria-labelledby="account-help-title">
        <h2 id="account-help-title">Account & listing reports</h2>
        <details><summary>I cannot access my account or verify my email</summary><p>Request a new password reset or email verification link. Check your spam folder as well. If a link expires, request a new one instead of reusing the old one.</p><div className="help-links"><Link to="/forgot-password">Reset password</Link><Link to="/verify-email">Verify email address</Link></div></details>
        <details><summary>How do I report a problematic listing?</summary><p>Open the listing page and use the report listing form. Specify the reason and a brief description of the issue. An administrator reviews the report; reporting does not automatically remove the listing.</p></details>
        <p>A saved listing is a shortcut for later viewing — it does not reserve the property. The legacy hourly space booking system has a separate flow and rules from the stays described here.</p>
      </section>
      <p className="help-note">This project is under active development. This guide describes current app features; it is not a substitute for the terms of service and privacy policy yet to be published before public launch.</p>
      <Link to="/">Back to property listings</Link>
    </main>
  </div>;
}
