import { z } from "zod";
import { badRequest } from "./errors";

export const MAX_TITLE = 200;
export const MAX_CONTENT_BYTES = 1_000_000; // ~1 MB of HTML per document

const title = z
  .string()
  .trim()
  .min(1, "Title can't be empty.")
  .max(MAX_TITLE, `Title must be ${MAX_TITLE} characters or fewer.`);

const content = z
  .string()
  .refine((s) => Buffer.byteLength(s, "utf8") <= MAX_CONTENT_BYTES, "Document is too large (1 MB limit).");

export const createDocumentSchema = z.object({
  title: title.optional(),
  contentHtml: content.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: title.optional(),
    contentHtml: content.optional(),
    baseVersion: z.number().int().positive(),
  })
  .refine((v) => v.title !== undefined || v.contentHtml !== undefined, "Nothing to update.");

export const shareSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["viewer", "editor"]),
});

export const loginSchema = z.object({ userId: z.string().min(1) });

export const DOC_ID_RE = /^[a-z0-9-]{1,64}$/i;

/** Parse or throw a 400 with the first human-readable message. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw badRequest(issue?.message ?? "Invalid request.", { issues: result.error.issues });
  }
  return result.data;
}
