import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "./api";

function failure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return error.message;
    if ([400, 409, 410].includes(error.status)) return "This link is invalid, expired, or has already been used. Request a new link.";
    if (error.status === 403) return "Password recovery is unavailable in demo mode. Use the provided demo account.";
    if (error.status === 503) return "Password recovery is temporarily unavailable. Please try again later.";
    if (error.status === 422) return "Please check your input and password length.";
  }
  return "Request failed. Check your connection and try again.";
}

export function ForgotPasswordPage() {
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || Date.now() < retryAt) return;
    setBusy(true); setError(""); setSent(false);
    try {
      await api.requestPasswordReset(email.trim());
      setSent(true);
    } catch (error) {
      setError(failure(error));
      if (error instanceof ApiError && error.status === 429) {
        const seconds = error.retryAfter ?? 60;
        setRemaining(seconds); setRetryAt(Date.now() + seconds * 1000);
      }
    }
    finally { setBusy(false); }
  }
  return <main id="main-content" tabIndex={-1} className="recovery-page">
    <Link to="/">StaySphere</Link>
    <h1>Forgot password</h1>
    <p>Enter your account email address to request a password reset link.</p>
    <form onSubmit={submit} className="auth-form">
      <label htmlFor="recovery-email">Email address</label>
      <input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      <button type="submit" disabled={busy || remaining > 0}>{busy ? "Sending…" : "Send link"}</button>
    </form>
    {sent && <p role="status">If an account exists for this address, you will receive a password reset link. Check your spam folder as well. If the message does not arrive, try again later.</p>}
    {error && <p role="alert">{error}</p>}
    {remaining > 0 && <p>Retry available in {remaining} s. No need to refresh this page.</p>}
    {retryAt > 0 && remaining === 0 && !sent && !busy && <p role="status">You can request a link again.</p>}
    <Link to="/account">Back to sign in</Link>
  </main>;
}

export function ResetPasswordPage({ token }: { token: string }) {
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [invalidField, setInvalidField] = useState<"password" | "confirmation" | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setInvalidField(null); setVisible(false);
    if (password !== confirmation) { setError("Passwords do not match."); setInvalidField("confirmation"); confirmationInput.current?.focus(); return; }
    if (new TextEncoder().encode(password).length > 72) { setError("Password is too long. Please use a shorter password."); setInvalidField("password"); passwordInput.current?.focus(); return; }
    setBusy(true);
    try {
      await api.confirmPasswordReset(token, password);
      localStorage.removeItem("staysphere_token");
      setPassword(""); setConfirmation(""); setDone(true);
    } catch (error) { setError(failure(error)); }
    finally { setBusy(false); }
  }
  return <main id="main-content" tabIndex={-1} className="recovery-page">
    <Link to="/">StaySphere</Link>
    <h1>New password</h1>
    {done ? <p role="status">Your password has been changed. Sign in with your new password; previous sessions and API keys are no longer valid.</p> : !token ? <p role="alert">Link is missing or invalid. Open the link from your email or request a new one.</p> : <>
      <p id="password-guidance">Enter a new password of at least 8 characters. The link can only be used once.</p>
      <form onSubmit={submit} className="auth-form">
        <label htmlFor="new-password">New password</label>
        <input ref={passwordInput} id="new-password" type={visible ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" spellCheck={false} aria-invalid={invalidField === "password"} aria-describedby={invalidField === "password" ? "password-guidance reset-error" : "password-guidance"} minLength={8} maxLength={72} required value={password} onChange={event => { setPassword(event.target.value); setInvalidField(null); setError(""); }} disabled={busy} />
        <label htmlFor="confirm-password">Confirm password</label>
        <input ref={confirmationInput} id="confirm-password" type={visible ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" spellCheck={false} aria-invalid={invalidField === "confirmation"} aria-describedby={invalidField === "confirmation" ? "reset-error" : undefined} minLength={8} maxLength={72} required value={confirmation} onChange={event => { setConfirmation(event.target.value); setInvalidField(null); setError(""); }} disabled={busy} />
        <button type="button" aria-controls="new-password confirm-password" aria-pressed={visible} disabled={busy} onClick={() => setVisible(value => !value)}>Show passwords</button>
        <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
      </form>
    </>}
    {error && <p id="reset-error" role="alert">{error}</p>}
    {!done && <Link to="/forgot-password">Request a new link</Link>}
    <Link to="/account">Back to sign in</Link>
  </main>;
}
