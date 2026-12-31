import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { PropertyPhoto } from "./property-types";
import "./property-photos.css";

export function OwnerPhoto({ photo }: { photo: PropertyPhoto }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    api.ownerPhotoBlob(photo.property_id, photo.id, controller.signal).then(blob => {
      if (!controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); }
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [photo.id, photo.property_id]);
  return url && !error ? <img src={url} alt={`Photo ${photo.position + 1}`} onError={() => setError(true)} /> : <p>{error ? "Preview unavailable" : "Loading photo…"}</p>;
}

type PendingPhoto = { file: File; requestId: string };
function errorMessage(err: unknown) {
  if (err instanceof ApiError && err.status === 429) return err.message;
  const status = err instanceof ApiError ? err.status : 0;
  return status === 413 ? "Photo is too large: up to 10 MB and 20 megapixels." : status === 415 ? "File is not a valid JPEG, PNG, or WebP photo." : status === 409 ? "The photo list changed or the limit of 12 was reached. Refresh photos." : status === 503 && err instanceof ApiError && err.retryAfter !== undefined ? err.message : status === 503 ? "Photo storage is not configured on the server yet." : status === 401 || status === 403 ? "Check your sign-in and access to this listing." : "Change failed. Please try again.";
}

export default function PropertyPhotoManager({ propertyId, title, onPhotosChange }: { propertyId: number; title: string; onPhotosChange?: (id: number, photos: PropertyPhoto[]) => void }) {
  const [photos, setPhotos] = useState<PropertyPhoto[]>([]);
  const [pending, setPending] = useState<PendingPhoto[]>([]);
  const [hasLoadedPhotos, setHasLoadedPhotos] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    api.ownerPhotos(propertyId).then(result => { if (active) { setPhotos(result); setHasLoadedPhotos(true); setLoading(false); } }).catch(err => { if (active) { setError(errorMessage(err)); setLoading(false); } });
    return () => { active = false; };
  }, [propertyId, version]);
  useEffect(() => { if (hasLoadedPhotos) onPhotosChange?.(propertyId, photos); }, [hasLoadedPhotos, onPhotosChange, propertyId, photos]);
  async function upload() {
    setBusy(true); setError(""); setNotice("");
    let uploaded = 0;
    for (const item of pending) {
      try {
        const photo = await api.uploadPropertyPhoto(propertyId, item.file, item.requestId);
        setPhotos(current => [...current.filter(existing => existing.id !== photo.id), photo].sort((a, b) => a.position - b.position));
        setPending(current => current.filter(candidate => candidate.requestId !== item.requestId));
        uploaded += 1;
      } catch (err) { setError(`${item.file.name}: ${errorMessage(err)} Remaining files are kept for retry.`); break; }
    }
    if (uploaded) setNotice(`Photos uploaded: ${uploaded}.`);
    setBusy(false);
  }
  async function reorder(ids: number[]) {
    setBusy(true); setError(""); setNotice("");
    try { setPhotos(await api.reorderPropertyPhotos(propertyId, ids)); setNotice("Order saved. The first photo is the cover photo."); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  function move(index: number, step: number) {
    const ids = photos.map(photo => photo.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    void reorder(ids);
  }
  async function remove(id: number) {
    setBusy(true); setError(""); setNotice("");
    try { await api.deletePropertyPhoto(propertyId, id); setPhotos(current => current.filter(photo => photo.id !== id)); setDeleteId(null); setNotice("Photo removed."); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <section className="property-photo-manager" aria-label={`Photos: ${title}`}>
    <h3>Photos: {title}</h3><p>Up to 12 photos. JPEG, PNG, or WebP, up to 10 MB and 20 megapixels per file. The first photo is the cover photo.</p>
    <button type="button" disabled={busy || loading} onClick={() => { setLoading(true); setError(""); setVersion(value => value + 1); }}>Refresh photos</button>
    {loading ? <p role="status">Loading photos…</p> : <fieldset disabled={busy}>
      <label>Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => {
        const files = Array.from(event.target.files ?? []); event.target.value = ""; setError("");
        if (files.some(file => file.size > 10 * 1024 * 1024) || files.length + photos.length + pending.length > 12) { setError("Select files up to 10 MB, maximum 12 photos total."); return; }
        setPending(current => [...current, ...files.map(file => ({ file, requestId: crypto.randomUUID() }))]);
      }} /></label>
      {pending.length > 0 && <div><ul>{pending.map(item => <li key={item.requestId}>{item.file.name} <button type="button" aria-label={`Remove from queue: ${item.file.name}`} onClick={() => setPending(current => current.filter(candidate => candidate.requestId !== item.requestId))}>Remove from queue</button></li>)}</ul><button type="button" onClick={() => void upload()}>Upload photos ({pending.length})</button></div>}
      {photos.length === 0 && <p>No photos yet. The listing currently shows an illustration.</p>}
      <ol className="property-photo-editor-grid">{photos.map((photo, index) => <li key={photo.id}>
        <OwnerPhoto photo={photo} /><strong>{index === 0 ? "Cover photo" : `Photo ${index + 1}`}</strong>
        <div><button type="button" disabled={index === 0} aria-label={`Set photo ${index + 1} as cover`} onClick={() => void reorder([photo.id, ...photos.filter(item => item.id !== photo.id).map(item => item.id)])}>Cover</button>
          <button type="button" disabled={index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => move(index, -1)}>←</button><button type="button" disabled={index === photos.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => move(index, 1)}>→</button>
          <button type="button" aria-label={`Delete photo ${index + 1}`} onClick={() => setDeleteId(photo.id)}>Delete</button></div>
        {deleteId === photo.id && <div><p>Permanently remove this photo from the listing?</p><button type="button" onClick={() => void remove(photo.id)}>Confirm delete</button><button type="button" onClick={() => setDeleteId(null)}>Cancel</button></div>}
      </li>)}</ol>
    </fieldset>}
    {busy && <p role="status">Saving photos…</p>}{error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>;
}
