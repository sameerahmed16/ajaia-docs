import fs from "node:fs";
import path from "node:path";
import { SEED_USERS, WELCOME_DOC } from "./seed";

/**
 * Minimal query interface shared by node-postgres (production) and PGlite
 * (local dev + tests). Both speak real Postgres SQL with $1-style params,
 * so there is exactly one SQL dialect in the codebase.
 */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const g = globalThis as unknown as { __ajaiaDb?: Promise<Queryable> };
let override: Queryable | null = null;

/** Tests inject an in-memory PGlite instance. */
export function setDbForTesting(db: Queryable | null) {
  override = db;
}

async function createDb(): Promise<Queryable> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const isLocal = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({
      connectionString: url,
      max: 3,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    return {
      query: async <T,>(sql: string, params?: unknown[]) => {
        const res = await pool.query(sql, params as unknown[]);
        return { rows: res.rows as T[] };
      },
    };
  }

  if (process.env.VERCEL) {
    // Serverless filesystems are ephemeral: fail loudly instead of silently losing data.
    throw new Error("DATABASE_URL must be set in a serverless deployment.");
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  return {
    query: async <T,>(sql: string, params?: unknown[]) => {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows };
    },
  };
}

export async function getDb(): Promise<Queryable> {
  if (override) return override;
  if (!g.__ajaiaDb) {
    g.__ajaiaDb = createDb()
      .then(async (db) => {
        await migrate(db);
        return db;
      })
      .catch((err) => {
        g.__ajaiaDb = undefined; // allow a retry on the next request
        throw err;
      });
  }
  return g.__ajaiaDb;
}

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
     id         TEXT PRIMARY KEY,
     email      TEXT NOT NULL UNIQUE,
     name       TEXT NOT NULL,
     color      TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS documents (
     id           TEXT PRIMARY KEY,
     owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     title        TEXT NOT NULL,
     content_html TEXT NOT NULL DEFAULT '',
     version      INTEGER NOT NULL DEFAULT 1,
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL
   )`,
  `CREATE INDEX IF NOT EXISTS documents_owner_idx ON documents(owner_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS document_shares (
     document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
     user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     role        TEXT NOT NULL CHECK (role IN ('viewer', 'editor')),
     created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
     PRIMARY KEY (document_id, user_id)
   )`,
  `CREATE INDEX IF NOT EXISTS document_shares_user_idx ON document_shares(user_id)`,
];

/** Idempotent schema + seed. Safe to run on every cold start. */
export async function migrate(db: Queryable) {
  for (const sql of MIGRATIONS) await db.query(sql);

  for (const u of SEED_USERS) {
    await db.query(
      `INSERT INTO users (id, email, name, color) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [u.id, u.email, u.name, u.color],
    );
  }

  // A pre-shared document so reviewers can see sharing immediately.
  const inserted = await db.query(
    `INSERT INTO documents (id, owner_id, title, content_html, updated_by)
     VALUES ($1, $2, $3, $4, $2)
     ON CONFLICT (id) DO NOTHING RETURNING id`,
    [WELCOME_DOC.id, WELCOME_DOC.ownerId, WELCOME_DOC.title, WELCOME_DOC.html],
  );
  if (inserted.rows.length > 0) {
    for (const s of WELCOME_DOC.shares) {
      await db.query(
        `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [WELCOME_DOC.id, s.userId, s.role],
      );
    }
  }
}
