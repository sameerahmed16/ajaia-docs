# Architecture note

## The product bet

"Google Docs-lite" can sprawl in any direction. I asked what would make a small team **trust** a shared editor on day one, and chose depth in three places:

1. **The editing loop feels finished.** Real formatting, autosave with an honest status indicator, keyboard shortcuts, and no lost work on refresh or tab close.
2. **Sharing is correct.** Owner, editor and viewer rules are enforced on the server in one place, tested, and visible in the UI.
3. **Two people editing at once never silently lose work.** This is where lightweight editors usually fail, and the cheapest way to fail badly.

Everything else (real-time cursors, comments, history) is a feature *on top* of those three. None of it is worth having if they're shaky.

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js 15 (App Router) + TypeScript** | One deployable for UI and API. Server components load data without client waterfalls. |
| Editor | **Tiptap 2** (ProseMirror) | Battle-tested document model, schema-enforced formatting, and accessible keyboard behavior for free. |
| Storage | **Postgres** (Supabase in prod, **PGlite** locally and in tests) | Real relational constraints for sharing (FKs, CHECK on role, composite PK). PGlite is Postgres compiled to WASM, so dev, tests and prod run **the same SQL dialect** and local setup is just `npm install`. |
| Validation | **zod** | Every API input is parsed and returns human-readable 400s. |
| Hosting | **Vercel + Supabase free tiers** | Costs reviewers nothing and needs no credit card. |

## Request flow

```
Browser ──fetch──▶ route handler ──▶ requireUser() ──▶ zod parse ──▶ lib/documents.ts ──▶ Postgres
                    (src/app/api)     signed cookie      400 on bad     ALL access rules      (pg / PGlite)
                                      401 if missing     input          403 / 404 / 409
```

Route handlers are deliberately thin. **`lib/documents.ts` is the only place access is decided.** Every function takes the acting user's id and resolves their role (`owner | editor | viewer`) before doing anything. A new endpoint can't forget a permission check, and the rules are unit-tested without HTTP.

## Data model

```sql
users            (id, email UNIQUE, name, color)
documents        (id, owner_id → users, title, content_html, version, created_at, updated_at, updated_by → users)
document_shares  (document_id → documents ON DELETE CASCADE, user_id → users, role CHECK IN ('viewer','editor'),
                  PRIMARY KEY (document_id, user_id))
```

- **Ownership is a column, not a share row.** There is always exactly one owner, and "owned vs shared" lists are trivial queries.
- **Re-sharing is an upsert.** Sharing again with a different role changes the role and never duplicates it.
- **Migrations are idempotent** (`CREATE … IF NOT EXISTS`, `ON CONFLICT DO NOTHING`) and run on cold start. That is fine at this scope; a real system would use versioned migrations.

## Key decisions

**Store sanitized HTML, not ProseMirror JSON.** HTML is what imports naturally produce (`marked`, `mammoth`), it's human-readable in the DB, it exports easily, and Tiptap round-trips it losslessly for the supported schema. The risk of HTML is XSS, so **every write path** (editor saves and imports) passes through one server-side allowlist (`lib/sanitize.ts`). The allowlist keeps only the tags the editor supports, `text-align` as the only style, and http/https/mailto links. Tests check that scripts, event handlers, `javascript:` URLs and images are stripped.

**Optimistic concurrency instead of real-time sync.** Each document has an integer `version`. A save is
`UPDATE … SET version = version + 1 WHERE id = $1 AND version = $baseVersion`, which is atomic with no locks. Zero rows updated means someone else saved first, so the server returns `409` with *who* and *when*. The UI then offers "Load their version" or "Keep mine". It took about an hour, it is the difference between a demo and a tool people can trust, and it leaves a clean path to CRDTs later.

**Polling for awareness.** An open, idle document polls every 4 s. Remote saves appear automatically, and role changes or revocations take effect live. Polling skips while you have unsaved edits; those are protected by the version check instead. At this scale polling is simpler and more robust than websockets on serverless hosting.

**404 for "no access".** Unshared documents return the same 404 as nonexistent ones, so ids can't be enumerated.

**Simulated auth, real session mechanics.** Picking a seeded user sets an **HMAC-signed, httpOnly, SameSite=Lax** cookie, and tampered cookies are rejected (tested). Swapping in OAuth or magic links only changes *how the cookie is issued*; nothing downstream changes.

**Import is conversion-only.** `/api/import` turns a file into sanitized HTML and stores nothing. The same endpoint powers both "Upload as new document" and "Insert file into this document".

## Error handling

- One `AppError` type with HTTP status and code, and one wrapper (`lib/http.ts`) that turns it into `{ error: { code, message, details } }`. Unknown errors are logged and returned as a generic 500, so internals never leak.
- Limits: title 1–200 chars, content ≤ 1 MB, uploads ≤ 5 MB. Uploads are checked by extension plus a magic-byte check for `.docx`.
- Client: network failures keep edits dirty and retry with backoff. 403/404 during editing switch to read-only with a banner. Errors appear as toasts or inline form errors, never as blank screens.

## Testing

20 Vitest tests run against **real Postgres** (PGlite in-memory, fresh per test), not mocks:
- **Access control:** private docs are invisible (404); viewers can't write (403); editors can; only owners share, revoke and delete; revoking removes access; re-sharing changes the role; the owned/shared split works.
- **Concurrency:** a stale save gets a 409 with the right author, and the winner's content is preserved.
- **Persistence:** every supported format survives a save and reload.
- **Security:** sanitizer strips XSS vectors; forged session cookies are rejected.
- **Import/export:** Markdown, plain text (escaping), a real generated `.docx`, error cases, and HTML→Markdown.

I also verified every flow manually in a browser across three accounts: live updates, a forced conflict and its resolution, role upgrade and revocation while the doc was open, and drag-and-drop import.

## What I cut, and why

| Cut | Reason |
|---|---|
| Real-time co-editing (Yjs/CRDT, live cursors) | Needs a stateful websocket service; too big for the timebox. Conflict detection plus polling covers the trust problem now. |
| Real authentication | Not what's being evaluated; seeded users make sharing testable in seconds. The session layer is already production-shaped. |
| Version history, comments | Valuable, but each is a feature on top of the core. History is the first thing I'd add (see README). |
| Images and tables | Need blob storage and a richer schema. Imports degrade them to text and tell the user. |
| Public link sharing | Sharing is by account only, which is the safer default for internal docs. |
