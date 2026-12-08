# Walkthrough video script (target: about 4 minutes)

Setup before recording: two browser windows side by side, normal (left) and private (right), both on the live URL. Keep `samples/meeting-notes.md` handy.

---

**0:00 – 0:20 · Intro**
> "This is Ajaia Docs, a lightweight collaborative editor. I focused on three things: an editing loop that feels finished, sharing rules that are actually correct, and making sure two people editing at once never silently lose work."

**0:20 – 1:15 · Create and edit (left window, Alice)**
- Sign in as Alice and point out the seeded-user login ("simulated auth, but a real signed session cookie").
- Click **Blank document**. The title is pre-selected; type "Design Review", press Enter.
- Use the style dropdown for Heading 2, a bulleted list, bold/italic/underline, a numbered list, and a Markdown shortcut (`## `).
- Point to the status: "Saving… → All changes saved". Refresh: everything persists.

**1:15 – 1:45 · Upload**
- Back on the dashboard, drag `meeting-notes.md` onto the page. It becomes a new document with headings and lists intact.
- Mention: ".txt, .md and .docx supported and stated in the UI; images and tables are simplified with a notice. 'Insert file' adds a file into an existing doc."

**1:45 – 2:50 · Sharing and collaboration (both windows)**
- Alice: **Share** → add bob@ajaia.dev as **Editor** and carol@ajaia.dev as **Viewer**.
- Right window: sign in as Bob → **Shared with me** tab → "Can edit · from Alice". Open it and type a line.
- Left window: Alice's open doc updates within seconds ("Bob updated this document").
- **Conflict demo:** both type at once. The second save gets "Bob saved changes while you were editing", with *Load their version* or *Keep mine*. "Versioned saves: a stale save is rejected with a 409 instead of overwriting."
- Switch the right window to Carol: view-only banner, no toolbar. Alice promotes Carol to editor and the toolbar appears live. Alice revokes, and Carol sees "access removed".

**2:50 – 3:30 · Engineering decisions**
- "All access rules live in one service module and are tested against real Postgres; unshared docs return 404 so ids can't be probed."
- "Content is stored as HTML, sanitized server-side on every write."
- "Postgres everywhere: Supabase in prod, PGlite (Postgres in WASM) locally, so `npm install && npm run dev` just works."
- Quick flash of `npm test`: 20 passing.

**3:30 – 3:50 · What I deprioritized**
> "I deliberately skipped real-time CRDT co-editing, real auth, comments and version history. Version history is next; the versioned-save design makes it a small step."

**3:50 – 4:15 · AI workflow**
> "I built this with Claude Code. It wrote most of the boilerplate and drove browser tests, but I made the calls: Postgres over SQLite because serverless disks are ephemeral, conflict detection over real-time sync, pinning TypeScript 5. Browser testing caught a real bug, where promoting a viewer triggered a phantom autosave, and I fixed it with a guard. Details are in AI_WORKFLOW.md."
