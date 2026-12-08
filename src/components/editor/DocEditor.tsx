"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import LinkExt from "@tiptap/extension-link";
import CharacterCount from "@tiptap/extension-character-count";
import type { DocDetail, Role, ShareEntry } from "@/lib/documents";
import { ACCEPTED_UPLOADS, api, ApiError, timeAgo } from "@/lib/client";
import { Avatar } from "../Avatar";
import { useToast } from "../Toast";
import { Toolbar } from "./Toolbar";
import { ShareDialog } from "./ShareDialog";
import { downloadMarkdown } from "./exportMarkdown";

type SaveStatus = "saved" | "dirty" | "saving" | "offline" | "conflict" | "readonly";

interface Conflict { by: string | null; at?: string }

const SAVE_DEBOUNCE_MS = 700;
const POLL_MS = 4000;

export function DocEditor({ initial, user }: { initial: DocDetail; user: { id: string; name: string; color: string } }) {
  const toast = useToast();
  const [role, setRole] = useState<Role>(initial.role);
  const editable = role !== "viewer";
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState<SaveStatus>(editable ? "saved" : "readonly");
  const [meta, setMeta] = useState({ updatedAt: initial.updatedAt, updatedByName: initial.updatedByName });
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [people, setPeople] = useState<ShareEntry[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [, tick] = useState(0);

  // Refs hold the save machine's state so async callbacks never read stale values.
  const versionRef = useRef(initial.version);
  const titleRef = useRef(initial.title);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const conflictRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content: initial.contentHtml,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      LinkExt.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } }),
      Placeholder.configure({ placeholder: editable ? "Start writing, or use the toolbar to add headings and lists…" : "" }),
      CharacterCount,
    ],
    editorProps: { attributes: { class: "prose", spellcheck: "true", "aria-label": "Document body" } },
  });

  // ---- Saving ------------------------------------------------------------
  const flush = useCallback(async () => {
    if (!editor || !dirtyRef.current || savingRef.current || conflictRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    savingRef.current = true;
    dirtyRef.current = false;
    setStatus("saving");
    try {
      const { document } = await api<{ document: DocDetail }>(`/api/documents/${initial.id}`, {
        method: "PATCH",
        json: {
          title: titleRef.current.trim() || undefined,
          contentHtml: editor.getHTML(),
          baseVersion: versionRef.current,
        },
      });
      versionRef.current = document.version;
      setMeta({ updatedAt: document.updatedAt, updatedByName: document.updatedByName });
      setStatus(dirtyRef.current ? "dirty" : "saved");
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 409) {
        dirtyRef.current = true; // our edits are still unsaved
        conflictRef.current = true;
        setConflict({ by: (err.details?.updatedByName as string) ?? null, at: err.details?.updatedAt as string });
        setStatus("conflict");
      } else if (err.status === 403 || err.status === 404) {
        setRevoked(true);
        setStatus("readonly");
        editor.setEditable(false, false);
        toast(err.message, "error");
      } else {
        dirtyRef.current = true;
        setStatus("offline");
        if (err.status === 400) toast(err.message, "error");
      }
    } finally {
      savingRef.current = false;
      if (dirtyRef.current && !conflictRef.current) {
        timerRef.current = setTimeout(flush, SAVE_DEBOUNCE_MS * 4); // retry / pick up edits made mid-save
      }
    }
  }, [editor, initial.id, toast]);

  const markDirty = useCallback(() => {
    // Never autosave from a read-only editor (e.g. a toggled-editable event).
    if (editor && !editor.isEditable) return;
    dirtyRef.current = true;
    if (!conflictRef.current) setStatus("dirty");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [editor, flush]);

  useEffect(() => {
    if (!editor) return;
    editor.on("update", markDirty);
    return () => { editor.off("update", markDirty); };
  }, [editor, markDirty]);

  // Ctrl/Cmd+S saves immediately; warn before leaving with unsaved changes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flush();
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current || savingRef.current) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  // ---- Live updates (lightweight polling) --------------------------------
  const applyRemote = useCallback((doc: DocDetail) => {
    if (!editor) return;
    editor.commands.setContent(doc.contentHtml, false);
    versionRef.current = doc.version;
    titleRef.current = doc.title;
    setTitle(doc.title);
    setMeta({ updatedAt: doc.updatedAt, updatedByName: doc.updatedByName });
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible" || revoked) return;
      if (dirtyRef.current || savingRef.current || conflictRef.current) return;
      try {
        const { document: doc } = await api<{ document: DocDetail }>(`/api/documents/${initial.id}`);
        if (doc.role !== role) {
          setRole(doc.role);
          editor.setEditable(doc.role !== "viewer", false);
          setStatus(doc.role === "viewer" ? "readonly" : "saved");
          toast(`Your access changed to ${doc.role}.`, "info");
        }
        // Re-check: the user may have started typing while the request was in flight.
        if (doc.version > versionRef.current && !dirtyRef.current && !savingRef.current) {
          applyRemote(doc);
          toast(`${doc.updatedByName ?? "Someone"} updated this document`, "info");
        }
      } catch (e) {
        if ((e as ApiError).status === 404) {
          setRevoked(true);
          editor.setEditable(false, false);
          setStatus("readonly");
        }
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [editor, initial.id, role, revoked, applyRemote, toast]);

  // Keep relative timestamps fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Load who has access (for the avatar stack).
  useEffect(() => {
    api<{ shares: ShareEntry[] }>(`/api/documents/${initial.id}/shares`).then((r) => setPeople(r.shares)).catch(() => {});
  }, [initial.id]);

  // Fresh blank docs: focus the title so the first keystroke names it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("new")) {
      titleInput.current?.select();
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // ---- Conflict resolution -----------------------------------------------
  async function resolveConflict(choice: "theirs" | "mine") {
    try {
      const { document: latest } = await api<{ document: DocDetail }>(`/api/documents/${initial.id}`);
      conflictRef.current = false;
      setConflict(null);
      if (choice === "theirs") {
        dirtyRef.current = false;
        applyRemote(latest);
        setStatus("saved");
        toast("Loaded the latest version", "success");
      } else {
        versionRef.current = latest.version; // rebase our copy on top and overwrite
        dirtyRef.current = true;
        await flush();
        toast("Saved your version", "success");
      }
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  // ---- Title, import, export ---------------------------------------------
  function onTitleChange(v: string) {
    setTitle(v);
    titleRef.current = v;
    markDirty();
  }

  async function insertFromFile(file: File) {
    if (!editor) return;
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<{ html: string; warnings: string[] }>("/api/import", { method: "POST", body: form });
      editor.chain().focus().insertContent(res.html).run();
      res.warnings.forEach((w) => toast(w, "info"));
      toast(`Inserted “${file.name}”`, "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      if (importInput.current) importInput.current.value = "";
    }
  }

  const closeShare = useCallback(() => setShareOpen(false), []);
  const words = editor?.storage.characterCount?.words?.() ?? 0;
  const isOwner = role === "owner";
  const others = people.filter((p) => p.userId !== user.id);

  const statusLabel: Record<SaveStatus, string> = {
    saved: "All changes saved",
    dirty: "Unsaved changes…",
    saving: "Saving…",
    offline: "Couldn't save — retrying",
    conflict: "Not saved — conflict",
    readonly: "View only",
  };

  return (
    <div className="editor-page">
      <header className="ed-header">
        <Link href="/" className="ed-home" aria-label="Back to documents" title="Back to documents">
          <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
            <rect x="4" y="2" width="22" height="28" rx="4" fill="var(--brand)" />
            <rect x="9" y="12" width="12" height="2.2" rx="1.1" fill="#fff" />
            <rect x="9" y="17" width="9" height="2.2" rx="1.1" fill="#fff" opacity=".8" />
            <rect x="9" y="22" width="11" height="2.2" rx="1.1" fill="#fff" opacity=".6" />
          </svg>
        </Link>
        <div className="ed-titlebox">
          <input
            ref={titleInput}
            className="ed-title"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            onBlur={() => { if (!title.trim()) onTitleChange(initial.title || "Untitled document"); flush(); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); editor?.commands.focus("start"); } }}
            readOnly={!editable}
            maxLength={200}
            aria-label="Document title"
          />
          <div className="ed-meta">
            <span className={`badge badge-${revoked ? "viewer" : role}`}>{revoked ? "No access" : role === "owner" ? "Owner" : role === "editor" ? "Can edit" : "View only"}</span>
            {status !== "readonly" && (
              <span className={`save-status s-${status}`} aria-live="polite">
                <span className="dot" />
                {statusLabel[status]}
              </span>
            )}
            <span className="muted small">
              · Edited {timeAgo(meta.updatedAt)}{meta.updatedByName ? ` by ${meta.updatedByName === user.name ? "you" : meta.updatedByName}` : ""}
            </span>
          </div>
        </div>
        <div className="ed-actions">
          <div className="avatar-stack" title={people.map((p) => `${p.name} (${p.role})`).join("\n")}>
            {others.slice(0, 4).map((p) => <Avatar key={p.userId} name={p.name} color={p.color} size={30} />)}
          </div>
          {editable && !revoked && (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => importInput.current?.click()} title="Insert the contents of a .txt, .md or .docx file at the cursor">
                Insert file
              </button>
              <input ref={importInput} type="file" accept={ACCEPTED_UPLOADS} hidden onChange={(e) => e.target.files?.[0] && insertFromFile(e.target.files[0])} />
            </>
          )}
          <div className="menu-wrap">
            <button className="btn btn-ghost btn-sm" onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen}>Export ▾</button>
            {exportOpen && (
              <div className="menu" onMouseLeave={() => setExportOpen(false)}>
                <button onClick={() => { editor && downloadMarkdown(title, editor.getHTML()); setExportOpen(false); }}>Markdown (.md)</button>
                <button onClick={() => { setExportOpen(false); setTimeout(() => window.print(), 50); }}>PDF (print)</button>
              </div>
            )}
          </div>
          <button className="btn btn-primary" onClick={() => setShareOpen(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            {isOwner ? "Share" : "Access"}
          </button>
        </div>
      </header>

      {editable && editor && !revoked && <Toolbar editor={editor} />}

      {conflict && (
        <div className="banner banner-warn" role="alert">
          <span>
            {conflict.by === user.name ? <>You saved this document in <b>another tab</b></> : <><b>{conflict.by ?? "Someone"}</b> saved changes</>}
            {" "}while you were editing. Your latest edits are not saved yet.
          </span>
          <span className="banner-actions">
            <button className="btn btn-sm" onClick={() => resolveConflict("theirs")}>Load their version</button>
            <button className="btn btn-sm btn-primary" onClick={() => resolveConflict("mine")}>Keep mine (overwrite)</button>
          </span>
        </div>
      )}
      {revoked && (
        <div className="banner banner-error" role="alert">
          Your access to this document was removed. <Link href="/">Back to documents</Link>
        </div>
      )}
      {!editable && !revoked && (
        <div className="banner banner-info">
          You have view-only access. {initial.ownerName} owns this document. Changes made by editors appear here automatically.
        </div>
      )}

      <main className="canvas">
        <article className="paper">
          {editor ? <EditorContent editor={editor} /> : <div className="prose" dangerouslySetInnerHTML={{ __html: initial.contentHtml }} />}
        </article>
        <footer className="ed-footer muted small">
          {words} word{words === 1 ? "" : "s"} · Autosaves as you type · Ctrl+S to save now
        </footer>
      </main>

      {shareOpen && (
        <ShareDialog
          docId={initial.id}
          title={title}
          isOwner={isOwner}
          ownerName={initial.ownerName}
          onClose={closeShare}
          onChange={setPeople}
        />
      )}
    </div>
  );
}
