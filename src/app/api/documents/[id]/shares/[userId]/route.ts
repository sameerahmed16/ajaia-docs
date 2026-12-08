import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { revokeShare } from "@/lib/documents";
import { json, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string; userId: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id, userId } = await params;
  return json({ shares: await revokeShare(await getDb(), user.id, id, userId) });
});
