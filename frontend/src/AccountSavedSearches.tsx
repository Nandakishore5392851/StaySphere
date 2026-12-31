import { useEffect, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { normalizedSearchPath } from "./saved-searches";
import type { AccountSearch, SavedSearch } from "./saved-searches";

function tokenSnapshot() {
  try { return localStorage.getItem("staysphere_token") ?? ""; } catch { return ""; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("focus", callback); };
}

export default function AccountSavedSearches(props: { path: string; localItems: SavedSearch[] }) {
  const token = useSyncExternalStore(subscribe, tokenSnapshot);
  return token ? <AccountSearchPanel key={token} {...props} token={token} /> : <p><a href="/account">Sign in</a> to save searches to your account and open them on other devices.</p>;
}

function AccountSearchPanel({ path, localItems, token }: { path: string; localItems: SavedSearch[]; token: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AccountSearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const normalized = normalizedSearchPath(path);
  const existing = items.find(item => normalizedSearchPath(item.path) === normalized);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.accountSearches(controller.signal).then(result => {
      if (!controller.signal.aborted && tokenSnapshot() === token) { setItems(result); setLoading(false); }
    }).catch(() => {
      if (!controller.signal.aborted && tokenSnapshot() === token) { setError("Account searches could not be loaded. Check your sign-in and try again."); setLoading(false); }
    });
    return () => controller.abort();
  }, [open, version, token]);

  async function mutate(data: SavedSearch | number | { searchId: number; enabled: boolean }) {
    if (busy || loading || tokenSnapshot() !== token) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (typeof data === "number") {
        await api.removeAccountSearch(data);
        if (tokenSnapshot() === token) { setItems(current => current.filter(item => item.id !== data)); setMessage("Search removed from your account."); }
      } else {
        const saved = "searchId" in data ? await api.setSearchAlerts(data.searchId, data.enabled) : await api.saveAccountSearch({ name: data.name, path: data.path });
        if (tokenSnapshot() === token) {
          setItems(current => [...current.filter(item => item.id !== saved.id), saved].sort((a, b) => a.id - b.id));
          setMessage("searchId" in data ? (saved.alerts_enabled ? "Alerts enabled." : "Alerts disabled.") : "Search saved to your account.");
        }
      }
    } catch (err) {
      if (tokenSnapshot() === token) setError(err instanceof ApiError && err.status === 409 ? "Your account already has 10 searches. Remove one or refresh the list." : "Change could not be confirmed. Check your sign-in and try again.");
    } finally { if (tokenSnapshot() === token) setBusy(false); }
  }

  return <div className="account-searches">
    <button className="ph-outline" type="button" aria-expanded={open} onClick={() => { if (!open) { setLoading(true); setError(""); setMessage(""); } setOpen(value => !value); }}>Account searches</button>
    {open && <section aria-label="Account searches">
      <h3>Account searches</h3>
      <p>Up to 10 searches available on every device where you sign in. Local searches are transferred individually and remain saved in your browser too.</p>
      <p>Alerts are enabled separately for each search. They arrive in your <a href="/account/notifications">in-app inbox</a> for new listings published after enabling. Older listings and later edits do not trigger alerts. Processing may take a few minutes; check availability on the listing.</p>
      <button className="ph-outline" type="button" disabled={busy || loading} onClick={() => { setLoading(true); setError(""); setMessage(""); setVersion(value => value + 1); }}>Refresh account searches</button>
      {loading && <p role="status">Loading account searches…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <form onSubmit={event => { event.preventDefault(); if (normalized && name.trim()) void mutate({ name: name.trim(), path: normalized }); }}>
        <label>Account search name<input required maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label>
        <button type="submit" className="ph-outline" disabled={busy || loading || !name.trim()}>{existing ? "Rename on account" : "Save search to account"}</button>
      </form>
      {!loading && !error && !items.length && <p>No account searches yet.</p>}
      <ul>{items.map(item => <li key={item.id} className="account-search-row"><a href={normalizedSearchPath(item.path) ?? "/"}>{item.name}</a><span>Alerts: {item.alerts_enabled ? "enabled" : "disabled"}</span><div><button className="ph-outline" type="button" disabled={busy || loading} aria-pressed={!!item.alerts_enabled} aria-label={`${item.alerts_enabled ? "Disable" : "Enable"} alerts: ${item.name}`} onClick={() => void mutate({ searchId: item.id, enabled: !item.alerts_enabled })}>{item.alerts_enabled ? "Disable alerts" : "Enable alerts"}</button><button className="ph-outline" type="button" disabled={busy || loading} aria-label={`Remove from account: ${item.name}`} onClick={() => void mutate(item.id)}>Remove</button></div></li>)}</ul>
      {!!localItems.length && <><h4>Transfer from this browser</h4><ul>{localItems.map(item => <li key={item.path}><span>{item.name}</span><button className="ph-outline" type="button" disabled={busy || loading || items.some(saved => normalizedSearchPath(saved.path) === item.path)} aria-label={`Save to account: ${item.name}`} onClick={() => void mutate(item)}>Save to account</button></li>)}</ul></>}
    </section>}
  </div>;
}
