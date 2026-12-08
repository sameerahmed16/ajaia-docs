import { PGlite } from "@electric-sql/pglite";
import { migrate, type Queryable } from "@/lib/db";

/** Fresh in-memory Postgres (PGlite) per test file, with schema + seed applied. */
export async function makeTestDb(): Promise<Queryable> {
  const pg = new PGlite();
  const db: Queryable = {
    query: async <T,>(sql: string, params?: unknown[]) => ({ rows: (await pg.query<T>(sql, params)).rows }),
  };
  await migrate(db);
  return db;
}

export const ALICE = "u_alice";
export const BOB = "u_bob";
export const CAROL = "u_carol";
