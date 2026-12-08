import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createDocument, listDocuments } from "@/lib/documents";
import { json, readJson, route } from "@/lib/http";
import { createDocumentSchema, parse } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireUser();
  return json(await listDocuments(await getDb(), user.id));
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = parse(createDocumentSchema, await readJson(req));
  const doc = await createDocument(await getDb(), user.id, input);
  return json({ document: doc }, 201);
});
