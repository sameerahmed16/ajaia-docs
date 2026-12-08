# AI workflow note

## Tools used

- **Claude Code** (Claude desktop app, agentic mode). Used for planning, scaffolding, writing code and tests, running commands, and driving a browser to check the UI.
- **Claude's built-in browser pane**, used to click through the real app across three seeded accounts and read console and server logs.
- **edge-tts** (Microsoft neural text-to-speech) for the walkthrough narration. The video says up front that the voice is generated.
- **Playwright + ffmpeg** to record the walkthrough. Claude Code wrote the scripts in [`tools/walkthrough/`](../tools/walkthrough/).
- No other code generators.

## Where AI materially sped things up

- **Boilerplate at volume:** route handlers, zod schemas, CSS for a polished Docs-like UI, the toolbar's SVG icons, and README tables. Hours of typing became minutes of review.
- **Library glue:** Tiptap extension setup, `mammoth` and `marked` conversion, the `sanitize-html` allowlist, and turndown rules for Markdown export.
- **Test scaffolding:** generating a *real* `.docx` in memory (WordprocessingML in a zip) so import is tested against an actual Word file, not a mock.
- **Verification loops:** scripting multi-user HTTP checks (Bob edits, Carol tries to write, a forged cookie, a bad upload) and browser checks in seconds.
- **The walkthrough video:** the narration script is mine; the video is generated from it. Playwright drives the *live* app scene by scene, paced to each narration clip, while a second user's edits run through the API, so the live-update and conflict demos are real behavior, not staged. Because it's scripted, the recording doubles as a two-user end-to-end check of the deployed build.

## What I changed or rejected

| AI output / default | What I did | Why |
|---|---|---|
| `npm install` pulled **TypeScript 7** by default | Pinned **TypeScript 5** | Next 15's build-time type checker relies on the TS 5 compiler API. Newest isn't safest. |
| **SQLite** as the obvious local store | Rejected for **Postgres everywhere** (PGlite locally) | SQLite on Vercel lives on an ephemeral disk and silently loses data. One SQL dialect from laptop to prod; the app also refuses to boot on Vercel without `DATABASE_URL`. |
| Store ProseMirror **JSON** | Chose **sanitized HTML** | Imports produce HTML, it's portable for export, and one server-side allowlist covers every write path. |
| Real-time collaboration with **Yjs** | Deferred; built **versioned saves + 409 conflict UX** | A trustworthy result inside the timebox, with no stateful websocket infra on serverless. |
| Editor switching between read-only and editable | **Bug found in browser testing:** Tiptap's `setEditable()` fires an update event, so promoting a viewer to editor triggered a phantom autosave credited to them | Passed `emitUpdate=false`, **and** added a guard so a non-editable editor can never autosave. |
| `mammoth` defaults | Added a style map | Word underline and strikethrough were silently dropped; caught by comparing imported output with the source file. |
| A shell heredoc mangled a regex (`\s` became `s`) | Caught by the test run and compiler; fixed by direct edit | A reminder to verify generated edits, not assume they landed as written. |
| Conflict banner said "Alice saved changes…" to Alice herself (same user, other tab) | Reworded to "You saved this document in another tab" | Small, but copy is part of UX quality. |

## How I verified correctness, UX and reliability

1. **Automated tests against real Postgres** (20 Vitest tests, PGlite in-memory). The access-control matrix, conflict detection, sanitization, imports and session signing are all tested, with no mocked database.
2. **Typecheck and production build** (`tsc --noEmit`, `next build`) on every significant change.
3. **Multi-user HTTP checks with curl:** an editor saves (200), the same save with a stale version (409 naming the author), a viewer writes (403), a viewer shares (403), a stranger reads a private doc (404), no cookie (401), a forged cookie (401), malformed JSON (400), a `.png` upload (415).
4. **Hands-on browser testing as Alice, Bob and Carol:** formatting via toolbar and shortcuts, persistence after reload, live update of another user's edit, a deliberately forced conflict and both resolutions, viewer mode, promoting a viewer to editor and revoking access while the doc was open, Markdown drag-and-drop import, and console and server logs checked for errors.
5. **Reading the diff.** I reviewed generated code for access checks, SQL parameterization (every query uses `$n` params) and error paths before accepting it.

**Principle:** AI wrote most of the characters; I own the decisions. Every scope cut, data-model choice and security boundary above was a deliberate call, and each was checked by a test or by watching it work.
