"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ShareEntry } from "@/lib/documents";
import { api } from "@/lib/client";
import { Avatar } from "../Avatar";
import { useToast } from "../Toast";

interface DirUser { id: string; name: string; email: string; color: string }

export function ShareDialog({ docId, title, isOwner, ownerName, onClose, onChange }: {
  docId: string; title: string; isOwner: boolean; ownerName: string;
  onClose: () => void; onChange: (shares: ShareEntry[]) => void;
}) {
  const toast = useToast();
  const [shares, setShares] = useState<ShareEntry[] | null>(null);
  const [directory, setDirectory] = useState<DirUser[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("editor");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ shares: ShareEntry[] }>(`/api/documents/${docId}/shares`).then((r) => setShares(r.shares)).catch((e) => setError(e.message));
    if (isOwner) api<{ users: DirUser[] }>("/api/users").then((r) => setDirectory(r.users)).catch(() => {});
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [docId, isOwner, onClose]);

  const suggestions = useMemo(
    () => directory.filter((u) => !shares?.some((s) => s.userId === u.id)),
    [directory, shares],
  );

  function applied(next: ShareEntry[]) {
    setShares(next);
    onChange(next);
  }

  async function share(targetEmail: string, targetRole: "viewer" | "editor", quiet = false) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ shares: ShareEntry[] }>(`/api/documents/${docId}/shares`, {
        method: "POST", json: { email: targetEmail, role: targetRole },
      });
      applied(r.shares);
      if (!quiet) {
        toast(`Shared with ${targetEmail} as ${targetRole === "editor" ? "an editor" : "a viewer"}`, "success");
        setEmail("");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(entry: ShareEntry) {
    setBusy(true);
    try {
      const r = await api<{ shares: ShareEntry[] }>(`/api/documents/${docId}/shares/${entry.userId}`, { method: "DELETE" });
      applied(r.shares);
      toast(`Removed ${entry.name}'s access`, "success");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(
      () => toast("Link copied. Only people with access can open it.", "success"),
      () => toast("Couldn't copy the link", "error"),
    );
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <h2 id="share-title">Share “{title}”</h2>

        {isOwner ? (
          <form className="share-form" onSubmit={(e) => { e.preventDefault(); if (email.trim()) share(email.trim(), role); }}>
            <input
              ref={inputRef}
              className="input"
              type="email"
              list="share-suggestions"
              placeholder="Add people by email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null); }}
              aria-label="Email address"
            />
            <datalist id="share-suggestions">
              {suggestions.map((u) => <option key={u.id} value={u.email}>{u.name}</option>)}
            </datalist>
            <select className="input select" value={role} onChange={(e) => setRole(e.target.value as "viewer" | "editor")} aria-label="Access level">
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
            </select>
            <button className="btn btn-primary" disabled={busy || !email.trim()}>Share</button>
          </form>
        ) : (
          <p className="muted small">Only {ownerName} (the owner) can change who has access.</p>
        )}

        {isOwner && suggestions.length > 0 && (
          <div className="suggest">
            <span className="muted small">Suggested:</span>
            {suggestions.map((u) => (
              <button key={u.id} type="button" className="chip" onClick={() => setEmail(u.email)}>
                <Avatar name={u.name} color={u.color} size={18} /> {u.name.split(" ")[0]}
              </button>
            ))}
          </div>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <h3 className="share-sub">People with access</h3>
        {!shares ? <p className="muted small">Loading…</p> : (
          <ul className="share-list">
            {shares.map((s) => (
              <li key={s.userId}>
                <Avatar name={s.name} color={s.color} size={32} />
                <span className="share-who">
                  <span>{s.name}</span>
                  <span className="muted small">{s.email}</span>
                </span>
                {s.role === "owner" ? (
                  <span className="muted small share-role">Owner</span>
                ) : isOwner ? (
                  <span className="share-actions">
                    <select
                      className="input select select-sm"
                      value={s.role}
                      disabled={busy}
                      onChange={(e) => share(s.email, e.target.value as "viewer" | "editor", true)}
                      aria-label={`Access level for ${s.name}`}
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button className="btn btn-ghost btn-sm danger" disabled={busy} onClick={() => revoke(s)}>Remove</button>
                  </span>
                ) : (
                  <span className="muted small share-role">{s.role === "editor" ? "Editor" : "Viewer"}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={copyLink}>Copy link</button>
          <button className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
