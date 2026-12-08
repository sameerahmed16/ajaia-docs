import { getDb } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { json, readJson, route } from "@/lib/http";
import { setSession } from "@/lib/auth";
import { loginSchema, parse } from "@/lib/validation";

export const POST = route(async (req) => {
  const { userId } = parse(loginSchema, await readJson(req));
  const db = await getDb();
  const { rows } = await db.query<{ id: string; name: string }>(`SELECT id, name FROM users WHERE id = $1`, [userId]);
  if (!rows[0]) throw notFound("Unknown account.");
  await setSession(rows[0].id);
  return json({ user: rows[0] });
});
