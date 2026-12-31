import { useEffect, useState } from "react";
import AccountSavedSearches from "./AccountSavedSearches";
import { MAX_SAVED_SEARCHES, normalizedSearchPath, readSavedSearches, SAVED_SEARCHES_KEY, writeSavedSearches } from "./saved-searches";
import type { SavedSearch } from "./saved-searches";
import "./saved-searches.css";

const storageError = "Searches were not saved. Check that your browser allows local storage and try again.";

function load() {
  try { return { items: readSavedSearches(), error: "" }; }
  catch { return { items: [] as SavedSearch[], error: "Saved searches are currently unavailable in this browser." }; }
}

export default function SavedSearches({ path }: { path: string }) {
  const [state, setState] = useState(load);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const normalized = normalizedSearchPath(path);
  const existing = state.items.find(item => item.path === normalized);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === SAVED_SEARCHES_KEY || event.key === null) { setState(load()); setMessage(""); }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function change(update: (items: SavedSearch[]) => SavedSearch[], success: string) {
    setMessage("");
    try {
      const items = update(readSavedSearches());
      writeSavedSearches(items);
      setState({ items, error: "" }); setMessage(success);
    } catch (error) {
      setState(current => ({ ...current, error: error instanceof RangeError ? error.message : storageError }));
    }
  }

  return <section className="saved-searches" aria-label="Saved searches">
    <h2>Saved searches</h2>
    <p>Save up to {MAX_SAVED_SEARCHES} searches in this browser. They reopen from page one with the same filters and dates. No alerts are sent for new listings.</p>
    <form onSubmit={event => {
      event.preventDefault();
      if (!name.trim() || normalized === null) return;
      change(items => {
        const previous = items.find(item => item.path === normalized);
        if (!previous && items.length >= MAX_SAVED_SEARCHES) throw new RangeError("10 searches are saved. Remove one to add a new one.");
        const entry = { name: name.trim(), path: normalized };
        return previous ? items.map(item => item.path === normalized ? entry : item) : [...items, entry];
      }, "Search saved in this browser.");
    }}>
      <label>Search name<input required maxLength={60} value={name} onChange={event => { setName(event.target.value); setMessage(""); }} placeholder="For example: 2-room apartment in Northport" /></label>
      <button className="ph-outline" type="submit" disabled={!name.trim() || normalized === null}>{existing ? "Rename saved search" : "Save current search"}</button>
    </form>
    {existing && <p>These filters are already saved as “{existing.name}”.</p>}
    {state.error && <p role="alert">{state.error} <button type="button" onClick={() => { setState(load()); setMessage(""); }}>Refresh saved searches</button></p>}
    {message && <p role="status">{message}</p>}
    {!state.items.length && !state.error && <p>No saved searches yet.</p>}
    <ul>{state.items.map(item => <li key={item.path}>
      <a href={item.path}>{item.name}</a>
      <button type="button" className="ph-outline" aria-label={`Remove search: ${item.name}`} onClick={() => change(items => items.filter(saved => saved.path !== item.path), "Search removed.")}>Remove</button>
    </li>)}</ul>
    <small>These searches are not tied to an account. Anyone using this browser profile can see them; clearing browser data removes them. Update saved dates before searching again if needed.</small>
    <AccountSavedSearches path={path} localItems={state.items} />
  </section>;
}
