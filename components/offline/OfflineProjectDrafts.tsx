"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudUpload, HardDrive, Trash2 } from "lucide-react";

type Draft = { id: string; title: string; project_type: string; description: string; created_at: string };
import { offlineDraftDbName } from "@/lib/klin-offline-owner";
const STORE = "project-drafts";

function openDb(ownerId:string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(offlineDraftDbName(ownerId), 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local draft storage is unavailable."));
  });
}

async function allDrafts(ownerId:string): Promise<Draft[]> {
  const db = await openDb(ownerId);
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { db.close(); resolve(request.result as Draft[]); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

async function saveDraft(ownerId:string,draft: Draft): Promise<void> {
  const db = await openDb(ownerId);
  return new Promise((resolve, reject) => {
    const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(draft);
    tx.oncomplete=()=>{db.close();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error("Draft write failed."))};
  });
}

async function removeDraft(ownerId:string,id: string): Promise<void> {
  const db = await openDb(ownerId);
  return new Promise((resolve, reject) => {
    const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(id);
    tx.oncomplete=()=>{db.close();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error("Draft delete failed."))};
  });
}

export default function OfflineProjectDrafts({ownerId}:{ownerId:string}) {
  const [locked,setLocked]=useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState("website");
  const [description, setDescription] = useState("");
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try { setDrafts(await allDrafts(ownerId)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not read local drafts."); }
  }, [ownerId]);

  useEffect(() => {
    setOnline(navigator.onLine);
    void refresh();
    const onlineHandler = () => { setOnline(true); };
    const offlineHandler = () => setOnline(false);
    const lock=()=>{setLocked(true);setDrafts([]);setTitle("");setDescription("");};
    const storage=(e:StorageEvent)=>{if(e.key==="klin-offline-session-ended")lock();};
    window.addEventListener("klin:session-ended",lock);window.addEventListener("storage",storage);
    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);
    return () => { window.removeEventListener("klin:session-ended",lock);window.removeEventListener("storage",storage);window.removeEventListener("online", onlineHandler); window.removeEventListener("offline", offlineHandler); };
  }, [refresh]);

  const save = async () => {
    if(locked)return;
    if (!title.trim()) { setError("Enter a project name."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      await saveDraft(ownerId,{
        id: crypto.randomUUID(),
        title: title.trim(),
        project_type: projectType,
        description: description.trim(),
        created_at: new Date().toISOString(),
      });
      setTitle(""); setDescription("");
      setMessage("Saved on this device. Use Sync drafts when you reconnect.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this draft.");
    } finally { setBusy(false); }
  };

  const sync = async () => {
    if (locked || !navigator.onLine || busy) return;
    setBusy(true); setError(""); setMessage("");
    let synced = 0;
    try {
      const pending = await allDrafts(ownerId);
      for (const draft of pending) {
        const response = await fetch("/api/projects", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "Idempotency-Key": draft.id, "X-Klin-Draft-Owner":ownerId },
          body: JSON.stringify({ title: draft.title, project_type: draft.project_type, description: draft.description }),
        });
        const data = await response.json() as { error?: string };
        if (!response.ok) throw new Error(data.error || `Could not sync "${draft.title}".`);
        await removeDraft(ownerId,draft.id);
        synced += 1;
      }
      setMessage(synced ? `Synced ${synced} local project draft(s) to your Klin account.` : "No pending local drafts.");
      await refresh();
      window.dispatchEvent(new CustomEvent("klin:projects-synced"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sync paused. Your remaining drafts are still stored on this device.");
      await refresh();
    } finally { setBusy(false); }
  };

  const clear = async () => {
    if(locked)return;
    if (!window.confirm("Delete all unsynced project drafts from this device? This cannot be undone.")) return;
    setBusy(true);
    try { for (const draft of await allDrafts(ownerId)) await removeDraft(ownerId,draft.id); setMessage("Local drafts deleted."); await refresh(); }
    catch { setError("Could not clear local drafts."); }
    finally { setBusy(false); }
  };

  if(locked)return <p>Local drafts locked after sign-out. Sign in and reopen Projects to access your account’s drafts.</p>;
  return (
    <section className="module-card offline-drafts-card">
      <div className="module-card-title"><HardDrive size={17} /><h2>Offline project drafts</h2><span className="module-count">{drafts.length}</span></div>
      <p className="offline-drafts-copy">Save project ideas on this device without internet. When online, sync them to your signed-in Klin account.</p>
      <div className="offline-draft-form">
        <label htmlFor="offline-project-title">Project name</label>
        <input id="offline-project-title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="My website or app idea" />
        <label htmlFor="offline-project-type">Project type</label>
        <select id="offline-project-type" value={projectType} onChange={(event) => setProjectType(event.target.value)}>
          <option value="website">Website</option><option value="app">App</option><option value="game">Game</option><option value="music">Music</option><option value="image">Image</option><option value="video">Video</option><option value="other">Other</option>
        </select>
        <label htmlFor="offline-project-description">Description</label>
        <textarea id="offline-project-description" value={description} maxLength={4000} rows={3} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the project…" />
        <div className="offline-draft-actions">
          <button type="button" className="module-submit" disabled={busy || !title.trim()} onClick={() => void save()}>Save on this device</button>
          <button type="button" className="module-refresh" disabled={busy || !online || drafts.length === 0} onClick={() => void sync()}><CloudUpload size={14} /> {busy ? "Working…" : "Sync drafts"}</button>
        </div>
      </div>
      {!online && <div className="module-alert module-alert-warning">Offline: drafts are stored locally. Sign-in, AI generation, cloud builds, publishing, and payments need internet.</div>}
      {error && <div className="module-alert module-alert-error" role="alert">{error}</div>}
      {message && <div className="module-alert module-alert-info" role="status">{message}</div>}
      {drafts.length > 0 && <div className="offline-pending-list">
        {drafts.map((draft) => <div className="offline-pending-row" key={draft.id}><div><strong>{draft.title}</strong><span>{draft.project_type} · saved {new Date(draft.created_at).toLocaleString()}</span></div><span className="offline-pending-tag">On this device</span></div>)}
        <button type="button" className="offline-clear-button" disabled={busy} onClick={() => void clear()}><Trash2 size={13} /> Delete local drafts</button>
      </div>}
      <p className="offline-privacy-note">Drafts are separated by account and only sync to the original account. They are not encrypted and someone with access to this browser profile could inspect them. Older unscoped drafts are not imported automatically. Do not store passwords or highly sensitive information here.</p>
    </section>
  );
}
