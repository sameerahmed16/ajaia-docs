import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listShares, shareDocument } from "@/lib/documents";
import { json, readJson, route } from "@/lib/http";
import { parse, shareSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ shares: await listShares(await getDb(), user.id, id) });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const input = parse(shareSchema, await readJson(req));
  return json({ shares: await shareDocument(await getDb(), user.id, id, input) });
});
