import { randomUUID } from "node:crypto";
import type { Queryable } from "./db";
import { badRequest, conflict, forbidden, notFound } from "./errors";
import { sanitizeDocumentHtml } from "./sanitize";
import { DOC_ID_RE } from "./validation";

/**
 * Document service. Every function takes the acting user's id and enforces
 * access itself, so route handlers can't forget a check.
 *
 * Access model:
 *   owner  -> read, edit, rename, share, revoke, delete
 *   editor -> read, edit, rename
 *   viewer -> read
 */
export type Role = "owner" | "editor" | "viewer";
export type ShareRole = Exclude<Role, "owner">;

export interface DocSummary {
  id: string;
  title: string;
  role: Role;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
  updatedByName: string | null;
  snippet: string;
}

export interface DocDetail extends Omit<DocSummary, "snippet"> {
  contentHtml: string;
  version: number;
  createdAt: string;
}

export interface ShareEntry {
  userId: string;
  name: string;
  email: string;
  color: string;
  role: Role;
}

export const canEdit = (role: Role) => role === "owner" || role === "editor";
export const canManageSharing = (role: Role) => role === "owner";

interface DocRow {
  id: string;
  title: string;
  content_html: string;
  version: number;
  created_at: Date | string;
  updated_at: Date | string;
  owner_id: string;
  owner_name: string;
  updated_by_name: string | null;
  share_role?: ShareRole | null;
}

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : new Date(d).toISOString());

function snippetOf(html: string) {
  return html
    .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/i, "") // title usually repeats as the first H1
    .replace(/<\/(p|h[1-6]|li|blockquote)>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

function toDetail(row: DocRow, role: Role): DocDetail {
  return {
    id: row.id,
    title: row.title,
    role,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    updatedAt: iso(row.updated_at),
    updatedByName: row.updated_by_name,
    contentHtml: row.content_html,
    version: Number(row.version),
    createdAt: iso(row.created_at),
  };
}

function toSummary(row: DocRow, role: Role): DocSummary {
  return {
    id: row.id,
    title: row.title,
    role,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    updatedAt: iso(row.updated_at),
    updatedByName: row.updated_by_name,
    snippet: snippetOf(row.content_html),
  };
}

const DOC_COLUMNS = `
  d.id, d.title, d.content_html, d.version, d.created_at, d.updated_at, d.owner_id,
  o.name AS owner_name, ub.name AS updated_by_name`;
const DOC_JOINS = `
  JOIN users o ON o.id = d.owner_id
  LEFT JOIN users ub ON ub.id = d.updated_by`;

/** Loads a document and the caller's role on it, or throws 404. */
async function loadWithRole(db: Queryable, userId: string, docId: string) {
  if (!DOC_ID_RE.test(docId)) throw notFound();
  const { rows } = await db.query<DocRow>(
    `SELECT ${DOC_COLUMNS}, s.role AS share_role
       FROM documents d ${DOC_JOINS}
       LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = $2
      WHERE d.id = $1`,
    [docId, userId],
  );
  const row = rows[0];
  if (!row) throw notFound();
  const role: Role | null = row.owner_id === userId ? "owner" : (row.share_role ?? null);
  // Same 404 as "doesn't exist" so document ids can't be probed.
  if (!role) throw notFound();
  return { row, role };
}

export async function listDocuments(db: Queryable, userId: string) {
  const owned = await db.query<DocRow>(
    `SELECT ${DOC_COLUMNS} FROM documents d ${DOC_JOINS}
      WHERE d.owner_id = $1 ORDER BY d.updated_at DESC`,
    [userId],
  );
  const shared = await db.query<DocRow>(
    `SELECT ${DOC_COLUMNS}, s.role AS share_role FROM documents d ${DOC_JOINS}
       JOIN document_shares s ON s.document_id = d.id AND s.user_id = $1
      ORDER BY d.updated_at DESC`,
    [userId],
  );
  return {
    owned: owned.rows.map((r) => toSummary(r, "owner")),
    shared: shared.rows.map((r) => toSummary(r, r.share_role as ShareRole)),
  };
}

export async function getDocument(db: Queryable, userId: string, docId: string): Promise<DocDetail> {
  const { row, role } = await loadWithRole(db, userId, docId);
  return toDetail(row, role);
}

export async function createDocument(
  db: Queryable,
  userId: string,
  input: { title?: string; contentHtml?: string },
): Promise<DocDetail> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO documents (id, owner_id, title, content_html, updated_by)
     VALUES ($1, $2, $3, $4, $2)`,
    [id, userId, input.title?.trim() || "Untitled document", sanitizeDocumentHtml(input.contentHtml ?? "")],
  );
  return getDocument(db, userId, id);
}

/**
 * Optimistic concurrency: the client sends the version it last saw. If someone
 * else saved in between, nothing is written and we return 409 with who changed it,
 * so the UI can offer "load theirs" vs "keep mine" instead of silently clobbering.
 */
export async function updateDocument(
  db: Queryable,
  userId: string,
  docId: string,
  input: { title?: string; contentHtml?: string; baseVersion: number },
): Promise<DocDetail> {
  const { role } = await loadWithRole(db, userId, docId);
  if (!canEdit(role)) throw forbidden("You have view-only access to this document.");

  const title = input.title?.trim();
  const html = input.contentHtml === undefined ? null : sanitizeDocumentHtml(input.contentHtml);

  const { rows } = await db.query<{ id: string }>(
    `UPDATE documents
        SET title = COALESCE($3, title),
            content_html = COALESCE($4, content_html),
            version = version + 1,
            updated_at = now(),
            updated_by = $5
      WHERE id = $1 AND version = $2
      RETURNING id`,
    [docId, input.baseVersion, title ?? null, html, userId],
  );

  if (rows.length === 0) {
    const current = await getDocument(db, userId, docId);
    throw conflict(
      `${current.updatedByName ?? "Someone"} saved a newer version while you were editing.`,
      { currentVersion: current.version, updatedByName: current.updatedByName, updatedAt: current.updatedAt },
    );
  }
  return getDocument(db, userId, docId);
}

export async function deleteDocument(db: Queryable, userId: string, docId: string) {
  const { role } = await loadWithRole(db, userId, docId);
  if (role !== "owner") throw forbidden("Only the owner can delete this document.");
  await db.query(`DELETE FROM documents WHERE id = $1`, [docId]);
}

export async function listShares(db: Queryable, userId: string, docId: string): Promise<ShareEntry[]> {
  const { row } = await loadWithRole(db, userId, docId);
  const owner = await db.query<{ id: string; name: string; email: string; color: string }>(
    `SELECT id, name, email, color FROM users WHERE id = $1`,
    [row.owner_id],
  );
  const shares = await db.query<{ id: string; name: string; email: string; color: string; role: ShareRole }>(
    `SELECT u.id, u.name, u.email, u.color, s.role
       FROM document_shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = $1 ORDER BY s.created_at ASC`,
    [docId],
  );
  return [
    ...owner.rows.map((u) => ({ userId: u.id, name: u.name, email: u.email, color: u.color, role: "owner" as Role })),
    ...shares.rows.map((u) => ({ userId: u.id, name: u.name, email: u.email, color: u.color, role: u.role as Role })),
  ];
}

export async function shareDocument(
  db: Queryable,
  userId: string,
  docId: string,
  input: { email: string; role: ShareRole },
): Promise<ShareEntry[]> {
  const { role, row } = await loadWithRole(db, userId, docId);
  if (!canManageSharing(role)) throw forbidden("Only the owner can change sharing.");

  const { rows } = await db.query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1)`, [input.email]);
  const target = rows[0];
  if (!target) throw notFound(`No Ajaia Docs account uses ${input.email}.`);
  if (target.id === row.owner_id) throw badRequest("The owner already has full access.");

  // Upsert: sharing again with a different role changes the role.
  await db.query(
    `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [docId, target.id, input.role],
  );
  return listShares(db, userId, docId);
}

export async function revokeShare(db: Queryable, userId: string, docId: string, targetUserId: string) {
  const { role } = await loadWithRole(db, userId, docId);
  if (!canManageSharing(role)) throw forbidden("Only the owner can change sharing.");
  await db.query(`DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2`, [docId, targetUserId]);
  return listShares(db, userId, docId);
}
