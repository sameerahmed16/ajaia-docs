import { requireUser } from "@/lib/auth";
import { badRequest, tooLarge } from "@/lib/errors";
import { json, route } from "@/lib/http";
import { convertUpload, MAX_UPLOAD_BYTES } from "@/lib/importers";

/**
 * Converts an uploaded .txt/.md/.docx into sanitized editor HTML.
 * Conversion is separate from persistence so the same endpoint powers both
 * "Upload as new document" (dashboard) and "Insert from file" (editor).
 */
export const POST = route(async (req) => {
  await requireUser();
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) throw tooLarge("Files must be 5 MB or smaller.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Expected a multipart upload with a 'file' field.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("No file was attached.");

  const bytes = Buffer.from(await file.arrayBuffer());
  return json(await convertUpload(file.name, bytes));
});
