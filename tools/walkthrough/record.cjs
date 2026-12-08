// Records the walkthrough against the live app, pacing each scene to its narration clip.
// Writes video to ./videos and scene start offsets to ./marks.json.
const { chromium, request } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE_URL || "https://ajaia-docs-sameer.vercel.app";
const SAMPLE_MD = path.resolve(__dirname, "../../samples/meeting-notes.md");
const SLIDES = "file:///" + path.resolve(__dirname, "slides.html").replace(/\\/g, "/");
const dur = JSON.parse(fs.readFileSync(path.join(__dirname, "durations.json"), "utf8"));
const GAP = 700; // breathing room after each narration clip
const W = 1280, H = 800;

// Fake cursor + click ripple, since headless video doesn't render the OS cursor.
const CURSOR_JS = `
(() => {
  const add = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id='__cur';
    c.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:transform .06s linear';
    c.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', e => { c.style.transform='translate('+(e.clientX-3)+'px,'+(e.clientY-2)+'px)'; }, true);
    addEventListener('mousedown', e => {
      const r=document.createElement('div');
      r.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;border:3px solid rgba(79,70,229,.7);width:14px;height:14px;left:'+(e.clientX-7)+'px;top:'+(e.clientY-7)+'px;transition:all .45s ease-out;opacity:1';
      document.documentElement.appendChild(r);
      requestAnimationFrame(()=>{r.style.transform='scale(3.2)';r.style.opacity='0';});
      setTimeout(()=>r.remove(),500);
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;

async function apiAs(userId) {
  const ctx = await request.newContext({ baseURL: BASE });
  const r = await ctx.post("/api/auth/login", { data: { userId } });
  if (!r.ok()) throw new Error("login failed " + userId);
  return ctx;
}

(async () => {
  const alice = await apiAs("u_alice");
  const bob = await apiAs("u_bob");
  await (await alice.get("/api/documents")).json(); // warm the serverless function + DB

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    recordVideo: { dir: path.join(__dirname, "videos"), size: { width: W, height: H } },
  });
  await context.addInitScript(CURSOR_JS);
  const page = await context.newPage();
  const t0 = Date.now();
  const marks = [];
  const created = [];
  const pause = (ms) => page.waitForTimeout(ms);

  async function scene(id, fn) {
    const start = Date.now();
    marks.push({ id, startMs: start - t0 });
    console.log("scene", id, ((start - t0) / 1000).toFixed(1) + "s");
    await fn();
    const remain = start + dur[id] + GAP - Date.now();
    if (remain > 0) await pause(remain);
    else console.log("  (actions overran narration by", -remain, "ms)");
  }

  async function click(locator) {
    await locator.waitFor({ state: "visible" });
    const b = await locator.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
    await pause(180);
    await locator.click();
  }
  const type = (text, delay = 38) => page.keyboard.type(text, { delay });
  const docId = () => page.url().split("/docs/")[1]?.split("?")[0];

  // ---- 1. Title -------------------------------------------------------------
  await page.goto(SLIDES + "?s=title");
  await scene("s01_intro", async () => {});

  // ---- 2. Login --------------------------------------------------------------
  await scene("s02_login", async () => {
    await page.goto(BASE + "/login");
    await page.mouse.move(640, 300);
    await pause(5500);
    await click(page.locator(".login-user", { hasText: "Alice Chen" }));
    await page.waitForURL(BASE + "/");
  });

  // ---- 3. Create -------------------------------------------------------------
  await scene("s03_create", async () => {
    await pause(2500);
    await click(page.getByRole("button", { name: /Blank document/ }));
    await page.waitForURL(/\/docs\//);
    await page.locator(".ProseMirror").waitFor();
    await pause(900);
    await type("Design Review: New Onboarding", 55);
    created.push(docId());
  });

  // ---- 4. Edit ---------------------------------------------------------------
  await scene("s04_edit", async () => {
    await page.keyboard.press("Enter"); // title -> body
    await type("## Summary");
    await page.keyboard.press("Enter");
    await type("The new onboarding flow is ");
    await page.keyboard.press("Control+b"); await type("ready"); await page.keyboard.press("Control+b");
    await type(" for a ");
    await page.keyboard.press("Control+i"); await type("limited"); await page.keyboard.press("Control+i");
    await type(" rollout, but we ");
    await click(page.getByRole("button", { name: "Underline" }));
    await type("must");
    await click(page.getByRole("button", { name: "Underline" }));
    await type(" fix two issues first.");
    await page.keyboard.press("Enter");
    await type("## Feedback"); await page.keyboard.press("Enter");
    await type("- Spacing feels tight on mobile"); await page.keyboard.press("Enter");
    await type("Empty states need clearer copy"); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
    await type("## Next steps"); await page.keyboard.press("Enter");
    await type("1. Fix spacing and copy"); await page.keyboard.press("Enter");
    await type("Ship to 10% of workspaces"); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
    await type("> Decision: launch behind a feature flag.");
    await page.locator(".save-status", { hasText: "All changes saved" }).waitFor({ timeout: 15000 });
  });

  // ---- 5. Reload -------------------------------------------------------------
  await scene("s05_reload", async () => {
    await pause(1500);
    await page.reload();
    await page.locator(".ProseMirror h2").first().waitFor();
    await page.mouse.move(700, 420, { steps: 10 });
  });

  // ---- 6. Upload -------------------------------------------------------------
  await scene("s06_upload", async () => {
    await click(page.locator(".ed-home"));
    await page.waitForURL(BASE + "/");
    await page.mouse.move(225, 170, { steps: 15 });
    await pause(3500); // narration: "supported types... and the interface says so"
    const chooser = page.waitForEvent("filechooser");
    await click(page.getByRole("button", { name: /Upload a file/ }));
    await (await chooser).setFiles(SAMPLE_MD);
    await page.waitForURL(/\/docs\//);
    await page.locator(".ProseMirror h1").waitFor();
    created.push(docId());
    await pause(3000);
    await page.mouse.move(905, 28, { steps: 20 }); // hover "Insert file"
  });
  const sharedDocId = created[1];

  // ---- 7. Share --------------------------------------------------------------
  await scene("s07_share", async () => {
    await click(page.getByRole("button", { name: "Share" }));
    const email = page.locator('.share-form input[type="email"]');
    await email.waitFor();
    await type("bob@ajaia.dev", 45);
    await click(page.locator(".share-form button", { hasText: "Share" }));
    await page.locator(".share-list li", { hasText: "Bob Martinez" }).waitFor();
    await email.click();
    await type("carol@ajaia.dev", 45);
    await page.locator('.share-form select').selectOption("viewer");
    await click(page.locator(".share-form button", { hasText: "Share" }));
    await page.locator(".share-list li", { hasText: "Carol Okafor" }).waitFor();
    await pause(1500);
    await click(page.getByRole("button", { name: "Done" }));
  });

  // ---- 8. Live update (Bob edits in the background) --------------------------
  await scene("s08_live", async () => {
    await pause(1500);
    const d = (await (await bob.get(`/api/documents/${sharedDocId}`)).json()).document;
    await bob.patch(`/api/documents/${sharedDocId}`, {
      data: { baseVersion: d.version, contentHtml: d.contentHtml + "<p><strong>Bob:</strong> I added owners for every action item.</p>" },
    });
    await page.getByText("I added owners for every action item").waitFor({ timeout: 15000 });
    await page.mouse.move(560, 32, { steps: 15 }); // toward "Edited ... by Bob"
  });

  // ---- 9. Conflict -------------------------------------------------------------
  await scene("s09_conflict", async () => {
    await click(page.locator(".ProseMirror p").last());
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    const typing = type("Alice: moving the launch review to Thursday.", 75);
    await pause(900);
    const d = (await (await bob.get(`/api/documents/${sharedDocId}`)).json()).document;
    await bob.patch(`/api/documents/${sharedDocId}`, {
      data: { baseVersion: d.version, contentHtml: d.contentHtml + "<p><strong>Bob:</strong> launch date confirmed for the 15th.</p>" },
    });
    await typing;
    await page.locator(".banner-warn").waitFor({ timeout: 15000 });
    await pause(5500);
    await click(page.getByRole("button", { name: "Load their version" }));
    await page.getByText("launch date confirmed for the 15th").waitFor();
  });

  // ---- 10. Viewer (Carol) ------------------------------------------------------
  await scene("s10_viewer", async () => {
    await click(page.locator(".ed-home"));
    await page.waitForURL(BASE + "/");
    await click(page.getByRole("button", { name: /Switch user/ }));
    await page.waitForURL(/\/login/);
    await click(page.locator(".login-user", { hasText: "Carol Okafor" }));
    await page.waitForURL(BASE + "/");
    await click(page.getByRole("tab", { name: /Shared with me/ }));
    await pause(1800);
    await click(page.locator(".doc-link", { hasText: "Weekly Sync" }));
    await page.locator(".banner-info").waitFor();
    await pause(3200);
    await page.goto(`${BASE}/docs/${created[0]}`); // Alice's unshared doc -> 404 page
    await pause(2600);
    await page.goto(`${BASE}/docs/${sharedDocId}`);
    await page.locator(".banner-info").waitFor();
  });

  // ---- 11. Live role change + revoke --------------------------------------------
  await scene("s11_roles", async () => {
    await alice.post(`/api/documents/${sharedDocId}/shares`, { data: { email: "carol@ajaia.dev", role: "editor" } });
    await page.locator(".toolbar").waitFor({ timeout: 15000 });
    await pause(2200);
    await alice.delete(`/api/documents/${sharedDocId}/shares/u_carol`);
    await page.locator(".banner-error").waitFor({ timeout: 15000 });
  });

  // ---- 12–14. Slides ----------------------------------------------------------------
  await page.goto(SLIDES + "?s=arch");
  await scene("s12_arch", async () => {});
  await page.goto(SLIDES + "?s=cuts");
  await scene("s13_cuts", async () => {});
  await page.goto(SLIDES + "?s=ai");
  await scene("s14_ai", async () => { });
  await pause(1200);

  const videoPath = await page.video().path();
  await context.close();
  await browser.close();

  // Leave the live demo data as reviewers found it.
  for (const id of created) await alice.delete(`/api/documents/${id}`);
  await alice.dispose(); await bob.dispose();

  fs.writeFileSync(path.join(__dirname, "marks.json"), JSON.stringify({ videoPath, marks }, null, 2));
  console.log("video:", videoPath);
})().catch((e) => { console.error(e); process.exit(1); });
