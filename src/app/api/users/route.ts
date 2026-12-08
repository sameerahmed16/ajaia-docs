import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { json, route } from "@/lib/http";

/** Directory of teammates, used for share suggestions. */
export const GET = route(async () => {
  await requireUser();
  const db = await getDb();
  const { rows } = await db.query(`SELECT id, name, email, color FROM users ORDER BY name`);
  return json({ users: rows });
});
