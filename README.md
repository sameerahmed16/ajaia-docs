# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import files, share them with teammates as **editors** or **viewers**, and see each other's changes without losing work.

> **Live app:** **https://ajaia-docs-sameer.vercel.app**
> **Walkthrough video:** see `WALKTHROUGH_VIDEO_URL.txt`

---

## Try it in 60 seconds

There are no passwords. The sign-in page lets you pick a seeded teammate:

| Account | Email | What to try |
|---|---|---|
| **Alice Chen** | alice@ajaia.dev | Owns **"Q3 Launch Plan (shared demo)"**. Share, change roles, revoke. |
| **Bob Martinez** | bob@ajaia.dev | **Editor** on the demo doc. Edit it and watch Alice's tab update. |
| **Carol Okafor** | carol@ajaia.dev | **Viewer** on the demo doc. Read-only toolbar-less view. |

**Best demo:** open the app in two browsers (or a normal and a private window). Sign in as Alice in one and Bob in the other, then open the same document in both.

Sample import files are in [`samples/`](samples/) (`meeting-notes.md`, `standup.txt`, `interview-notes.docx`).

---

## What works

**Documents**
- Create a blank document, rename it inline (the title is selected on create), delete it (owner only).
- Rich text: **bold**, *italic*, underline, strikethrough, Heading 1/2/3, bulleted and numbered lists, quotes, code blocks, dividers, links, text alignment, undo/redo, clear formatting. Standard shortcuts (Ctrl/Cmd+B/I/U, Ctrl+Shift+7/8, Markdown-style `# `, `- `, `1. `).
- **Autosave** about 0.7 s after you stop typing, with a visible status ("Saving…", "All changes saved", "Couldn't save, retrying"). Ctrl/Cmd+S saves immediately. The browser warns before you close a tab with unsaved changes.
- Word count, "Edited 2 min ago by Bob", avatars of everyone with access.

**File upload** (supported: **.txt, .md, .docx, up to 5 MB**, stated in the UI)
- **Upload as a new document** from the dashboard (button or drag-and-drop anywhere on the page). The first H1, or else the file name, becomes the title.
- **Insert file** into an open document at the cursor.
- Formatting is preserved: Markdown and Word headings, bold/italic/underline, lists, quotes and code. Images and tables are reduced to text, and the user sees a notice when that happens.
- Wrong type, empty file, oversized file and fake `.docx` each get a specific error message.

**Sharing**
- Every document has one **owner**. The owner shares by email as **Editor** (read + write) or **Viewer** (read-only), can change a role, and can revoke access.
- Dashboard tabs: **All / Owned by me / Shared with me**. Shared docs show "Can edit" or "View only" plus who shared them.
- Role changes reach an open document within about 4 seconds: a viewer promoted to editor gets the toolbar, and a revoked user sees "Your access was removed".
- Documents you can't access return **404, not 403**, so document ids can't be probed.

**Collaboration safety**
- **Optimistic concurrency:** every save carries the version it was based on. If someone else saved in between, the server rejects the save with `409` and the UI says *"Bob saved changes while you were editing"*, offering **Load their version** or **Keep mine**. Nobody's work is silently overwritten.
- **Live refresh:** an idle open document polls every 4 s and picks up other people's saves automatically.

**Export (stretch):** Markdown download, and PDF via a print stylesheet that strips the app chrome.

---

## Run locally

Requirements: **Node 20+**. No database to install: locally the app runs an embedded Postgres ([PGlite](https://pglite.dev)) stored in `./.data/`.

```bash
npm install
npm run dev          # http://localhost:3000
```

The schema and seed data are created on first request, so there are no migration steps.

```bash
npm test             # 20 tests: access control, conflicts, sanitization, imports, export, sessions
npm run typecheck
npm run build && npm start
```

To reset local data, stop the server and delete `.data/`.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Production only | Postgres connection string (Supabase transaction pooler, port 6543). If unset, the app uses embedded PGlite. |
| `SESSION_SECRET` | Production only | HMAC key for the session cookie. Required when `NODE_ENV=production`. |

See `.env.example`.

---

## Deployment

Deployed on **Vercel** (Next.js) with **Supabase Postgres** (free tier) for persistence. The app refuses to start on Vercel without `DATABASE_URL`, rather than writing to an ephemeral filesystem and quietly losing data.

To deploy your own copy: create a free Supabase project, copy its **transaction pooler** connection string, then on Vercel import the repo and set `DATABASE_URL` and `SESSION_SECRET`. Tables and seed users are created automatically on first request.

---

## Project structure

```
src/
  app/
    api/                  REST route handlers (thin: auth -> validate -> service)
      auth/login|logout   simulated sign-in (signed httpOnly cookie)
      documents/          list, create, get, update (versioned), delete
      documents/[id]/shares  list, grant/change role, revoke
      import/             .txt/.md/.docx -> sanitized HTML
    login/  docs/[id]/  page.tsx   server components (data loaded server-side)
  components/
    Dashboard.tsx         lists, tabs, search, create, upload, drag-drop
    editor/DocEditor.tsx  Tiptap editor, autosave state machine, conflicts, polling
    editor/Toolbar.tsx    formatting toolbar
    editor/ShareDialog.tsx
  lib/
    documents.ts          ★ all access rules live here (owner/editor/viewer)
    db.ts                 Postgres (prod) / PGlite (dev+test) + idempotent migrations
    importers.ts          file conversion
    sanitize.ts           server-side HTML allowlist
    auth.ts validation.ts errors.ts http.ts
tests/                    Vitest, run against a real in-memory Postgres
docs/                     ARCHITECTURE.md, AI_WORKFLOW.md, VIDEO_SCRIPT.md
```

## Status

**Complete:** everything listed under "What works".

**Not done (deliberately):** real authentication, real-time co-editing with live cursors, comments, version history, link sharing to people without an account, and image/table support. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#what-i-cut-and-why).

**Next 2–4 hours:**
1. Version history: snapshot on save (throttled), list and restore. The versioned-save design makes this a small addition.
2. Real-time co-editing with Yjs plus a websocket provider, replacing polling and conflict prompts with merges and live cursors.
3. Playwright end-to-end test of the two-user share-and-edit flow.
4. Comments anchored to text ranges.
