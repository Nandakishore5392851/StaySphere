import { useState } from "react";
import { Link } from "react-router-dom";
import { GoogleLoginOption } from "./GoogleLoginOption";
import { oauthRedirect } from "./oauthRedirect";
import "./oauth-feedback.css";

function oauthFeedbackMessage(error: string): string {
  if (error === "Google login was cancelled") return "Google sign-in was cancelled. You can start a new attempt or sign in with your email address.";
  if (error === "Google login expired" || error === "Invalid Google login state") return "Google sign-in expired or the link is no longer valid. Please start a new sign-in attempt.";
  return "Google sign-in failed. Try again or sign in with your email address.";
}

export default function OAuthFeedback() {
  const [visible, setVisible] = useState(Boolean(oauthRedirect.error));
  if (!visible) return null;
  return <section className="oauth-feedback" aria-labelledby="oauth-feedback-title">
    <h2 id="oauth-feedback-title">Google sign-in</h2>
    <p role="alert">{oauthFeedbackMessage(oauthRedirect.error)}</p>
    <GoogleLoginOption />
    <div className="oauth-feedback-actions">
      <Link to="/account" onClick={() => setVisible(false)}>Sign in with email</Link>
      <button type="button" onClick={() => setVisible(false)}>Dismiss notice</button>
    </div>
  </section>;
}
