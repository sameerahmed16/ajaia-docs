"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DocSummary } from "@/lib/documents";
import { ACCEPTED_UPLOADS, api, timeAgo } from "@/lib/client";
import { Logo } from "./Logo";
import { UserMenu } from "./UserMenu";
import { useToast } from "./Toast";

type Tab = "all" | "owned" | "shared";
interface Lists { owned: DocSummary[]; shared: DocSummary[] }

export function Dashboard({ user, initial }: { user: { name: string; email: string; color: string }; initial: Lists }) {
  const router = useRouter();
  const toast = useToast();
  const [docs, setDocs] = useState<Lists>(initial);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<null | "create" | "upload">(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Refresh when returning to the tab so newly shared docs show up.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") api<Lists>("/api/documents").then(setDocs).catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const visible = useMemo(() => {
    const base =
      tab === "owned" ? docs.owned : tab === "shared" ? docs.shared
      : [...docs.owned, ...docs.shared].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const q = query.trim().toLowerCase();
    return q ? base.filter((d) => d.title.toLowerCase().includes(q) || d.snippet.toLowerCase().includes(q)) : base;
  }, [docs, tab, query]);

  async function createBlank() {
    setBusy("create");
    try {
      const { document } = await api<{ document: { id: string } }>("/api/documents", { method: "POST", json: {} });
      router.push(`/docs/${document.id}?new=1`);
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(null);
    }
  }

  async function upload(file: File) {
    setBusy("upload");
    try {
      const form = new FormData();
      form.append("file", file);
      const converted = await api<{ title: string; html: string; warnings: string[] }>("/api/import", { method: "POST", body: form });
      const { document } = await api<{ document: { id: string } }>("/api/documents", {
        method: "POST",
        json: { title: converted.title, contentHtml: converted.html },
      });
      converted.warnings.forEach((w) => toast(w, "info"));
      toast(`Imported “${file.name}”`, "success");
      router.push(`/docs/${document.id}`);
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(null);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function remove(doc: DocSummary) {
    if (!confirm(`Delete “${doc.title}”? This removes it for everyone it's shared with.`)) return;
    const prev = docs;
    setDocs({ ...docs, owned: docs.owned.filter((d) => d.id !== doc.id) }); // optimistic
    try {
      await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      toast("Document deleted", "success");
    } catch (e) {
      setDocs(prev);
      toast((e as Error).message, "error");
    }
  }

  const counts = { all: docs.owned.length + docs.shared.length, owned: docs.owned.length, shared: docs.shared.length };

  return (
    <div
      className={`dash ${dragging ? "is-dragging" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) upload(f);
      }}
    >
      <header className="topbar">
        <Logo />
        <input
          className="search"
          type="search"
          placeholder="Search documents"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search documents"
        />
        <UserMenu user={user} />
      </header>

      <section className="hero">
        <div className="hero-inner">
          <h2>Start a document</h2>
          <div className="start-row">
            <button className="start-card" onClick={createBlank} disabled={busy !== null}>
              <span className="start-thumb start-blank">+</span>
              <span className="start-label">{busy === "create" ? "Creating…" : "Blank document"}</span>
            </button>
            <button className="start-card" onClick={() => fileInput.current?.click()} disabled={busy !== null}>
              <span className="start-thumb start-upload">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="start-label">{busy === "upload" ? "Importing…" : "Upload a file"}</span>
              <span className="start-sub">.txt, .md, .docx · max 5 MB</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPTED_UPLOADS}
              hidden
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </div>
          <p className="muted small">You can also drag a file anywhere on this page. Uploads become new, editable documents you own.</p>
        </div>
      </section>

      <main className="doc-list-wrap">
        <div className="tabs" role="tablist">
          {(["all", "owned", "shared"] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
              {t === "all" ? "All documents" : t === "owned" ? "Owned by me" : "Shared with me"}
              <span className="tab-count">{counts[t]}</span>
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="empty">
            {query ? <p>No documents match “{query}”.</p>
              : tab === "shared" ? <p>Nothing has been shared with you yet.</p>
              : <p>No documents yet. Create one or upload a file to get started.</p>}
          </div>
        ) : (
          <ul className="doc-list">
            {visible.map((d) => (
              <li key={d.id} className="doc-row">
                <Link href={`/docs/${d.id}`} className="doc-link">
                  <span className="doc-icon" aria-hidden>
                    <svg width="18" height="22" viewBox="0 0 18 22"><path d="M2 0h9l7 7v13a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z" fill={d.role === "owner" ? "var(--brand)" : "var(--teal)"} /><path d="M11 0v5a2 2 0 0 0 2 2h5" fill="#fff" opacity=".45" /></svg>
                  </span>
                  <span className="doc-main">
                    <span className="doc-title">{d.title}</span>
                    <span className="doc-snippet">{d.snippet || <i>Empty document</i>}</span>
                  </span>
                  <span className="doc-owner">
                    {d.role === "owner" ? (
                      <span className="badge badge-owner">Owned by you</span>
                    ) : (
                      <>
                        <span className={`badge badge-${d.role}`}>{d.role === "editor" ? "Can edit" : "View only"}</span>
                        <span className="muted small">from {d.ownerName}</span>
                      </>
                    )}
                  </span>
                  <span className="doc-time muted small" title={new Date(d.updatedAt).toLocaleString()}>
                    {timeAgo(d.updatedAt)}{d.updatedByName ? ` · ${d.updatedByName.split(" ")[0]}` : ""}
                  </span>
                </Link>
                {d.role === "owner" && (
                  <button className="icon-btn doc-delete" onClick={() => remove(d)} aria-label={`Delete ${d.title}`} title="Delete">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" strokeLinecap="round" /></svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
      {dragging && <div className="drop-overlay">Drop a .txt, .md or .docx file to import it</div>}
    </div>
  );
}
