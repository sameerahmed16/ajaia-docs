import { beforeEach, describe, expect, it } from "vitest";
import {
  createDocument, deleteDocument, getDocument, listDocuments, listShares,
  revokeShare, shareDocument, updateDocument,
} from "@/lib/documents";
import { AppError } from "@/lib/errors";
import type { Queryable } from "@/lib/db";
import { ALICE, BOB, CAROL, makeTestDb } from "./helpers";

/** Asserts a promise rejects with an AppError of the given HTTP status. */
async function expectStatus(p: Promise<unknown>, status: number) {
  const err = await p.then(() => null, (e) => e);
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).status).toBe(status);
}

let db: Queryable;
beforeEach(async () => {
  db = await makeTestDb();
});

describe("document ownership and sharing", () => {
  it("hides a private document from other users (404, not 403, so ids can't be probed)", async () => {
    const doc = await createDocument(db, ALICE, { title: "Private plan", contentHtml: "<p>secret</p>" });
    await expectStatus(getDocument(db, BOB, doc.id), 404);
    await expectStatus(updateDocument(db, BOB, doc.id, { contentHtml: "<p>x</p>", baseVersion: 1 }), 404);
  });

  it("separates owned and shared documents in each user's list", async () => {
    const doc = await createDocument(db, ALICE, { title: "Roadmap" });
    await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "viewer" });

    const alice = await listDocuments(db, ALICE);
    const bob = await listDocuments(db, BOB);
    expect(alice.owned.map((d) => d.id)).toContain(doc.id);
    expect(alice.shared.map((d) => d.id)).not.toContain(doc.id);
    expect(bob.owned.map((d) => d.id)).not.toContain(doc.id);
    const sharedEntry = bob.shared.find((d) => d.id === doc.id);
    expect(sharedEntry?.role).toBe("viewer");
    expect(sharedEntry?.ownerName).toBe("Alice Chen");
  });

  it("lets a viewer read but not edit", async () => {
    const doc = await createDocument(db, ALICE, { title: "Spec", contentHtml: "<p>v1</p>" });
    await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "viewer" });

    const seen = await getDocument(db, BOB, doc.id);
    expect(seen.role).toBe("viewer");
    expect(seen.contentHtml).toBe("<p>v1</p>");
    await expectStatus(updateDocument(db, BOB, doc.id, { contentHtml: "<p>hack</p>", baseVersion: seen.version }), 403);
  });

  it("lets an editor edit and rename, and records who edited", async () => {
    const doc = await createDocument(db, ALICE, { title: "Spec", contentHtml: "<p>v1</p>" });
    await shareDocument(db, ALICE, doc.id, { email: "BOB@ajaia.dev", role: "editor" }); // email is case-insensitive

    const updated = await updateDocument(db, BOB, doc.id, {
      title: "Spec v2", contentHtml: "<p><strong>v2</strong></p>", baseVersion: doc.version,
    });
    expect(updated.title).toBe("Spec v2");
    expect(updated.contentHtml).toBe("<p><strong>v2</strong></p>");
    expect(updated.version).toBe(doc.version + 1);
    expect(updated.updatedByName).toBe("Bob Martinez");
  });

  it("only lets the owner share, revoke, or delete", async () => {
    const doc = await createDocument(db, ALICE, { title: "Budget" });
    await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "editor" });

    await expectStatus(shareDocument(db, BOB, doc.id, { email: "carol@ajaia.dev", role: "editor" }), 403);
    await expectStatus(revokeShare(db, BOB, doc.id, BOB), 403);
    await expectStatus(deleteDocument(db, BOB, doc.id), 403);
  });

  it("revoking access removes the document from the recipient", async () => {
    const doc = await createDocument(db, ALICE, { title: "Hiring" });
    await shareDocument(db, ALICE, doc.id, { email: "carol@ajaia.dev", role: "viewer" });
    await getDocument(db, CAROL, doc.id); // has access

    const shares = await revokeShare(db, ALICE, doc.id, CAROL);
    expect(shares.map((s) => s.userId)).toEqual([ALICE]);
    await expectStatus(getDocument(db, CAROL, doc.id), 404);
  });

  it("re-sharing changes the role instead of duplicating", async () => {
    const doc = await createDocument(db, ALICE, { title: "Notes" });
    await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "viewer" });
    const shares = await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "editor" });
    expect(shares.filter((s) => s.userId === BOB)).toEqual([expect.objectContaining({ role: "editor" })]);
    expect((await listShares(db, BOB, doc.id)).length).toBe(2);
  });

  it("rejects sharing with unknown users or the owner", async () => {
    const doc = await createDocument(db, ALICE, { title: "Notes" });
    await expectStatus(shareDocument(db, ALICE, doc.id, { email: "nobody@ajaia.dev", role: "viewer" }), 404);
    await expectStatus(shareDocument(db, ALICE, doc.id, { email: "alice@ajaia.dev", role: "viewer" }), 400);
  });

  it("seeds a demo document shared with Bob (editor) and Carol (viewer)", async () => {
    expect((await listDocuments(db, BOB)).shared[0]).toMatchObject({ role: "editor", ownerName: "Alice Chen" });
    expect((await listDocuments(db, CAROL)).shared[0]).toMatchObject({ role: "viewer" });
  });
});

describe("saving", () => {
  it("detects concurrent edits instead of silently overwriting (409)", async () => {
    const doc = await createDocument(db, ALICE, { title: "Shared notes", contentHtml: "<p>start</p>" });
    await shareDocument(db, ALICE, doc.id, { email: "bob@ajaia.dev", role: "editor" });

    // Both open version 1. Bob saves first.
    await updateDocument(db, BOB, doc.id, { contentHtml: "<p>bob's change</p>", baseVersion: doc.version });
    // Alice's save is based on a stale version and must be rejected.
    const err = await updateDocument(db, ALICE, doc.id, { contentHtml: "<p>alice's change</p>", baseVersion: doc.version })
      .then(() => null, (e) => e as AppError);
    expect(err?.status).toBe(409);
    expect(err?.details).toMatchObject({ currentVersion: doc.version + 1, updatedByName: "Bob Martinez" });
    expect((await getDocument(db, ALICE, doc.id)).contentHtml).toBe("<p>bob's change</p>");
  });

  it("sanitizes stored HTML on every write", async () => {
    const doc = await createDocument(db, ALICE, {
      contentHtml: `<p onclick="steal()">Hi <script>alert(1)</script><a href="javascript:alert(1)">x</a></p><img src=x onerror=alert(1)>`,
    });
    expect(doc.contentHtml).not.toMatch(/script|onclick|onerror|javascript:|<img/i);
    expect(doc.contentHtml).toContain("Hi");
    expect(doc.title).toBe("Untitled document");
  });

  it("preserves supported formatting through a save/reload round trip", async () => {
    const html =
      `<h1>Title</h1><h2 style="text-align:center">Sub</h2><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s></p>` +
      `<ul><li><p>one</p></li></ul><ol><li><p>two</p></li></ol><blockquote><p>q</p></blockquote>`;
    const doc = await createDocument(db, ALICE, { contentHtml: html });
    expect((await getDocument(db, ALICE, doc.id)).contentHtml).toBe(html);
  });
});
