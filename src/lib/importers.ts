import { marked } from "marked";
import mammoth from "mammoth";
import { badRequest, tooLarge, unsupported } from "./errors";
import { sanitizeDocumentHtml } from "./sanitize";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".markdown", ".docx"] as const;
export const SUPPORTED_LABEL = ".txt, .md, .docx (max 5 MB)";

export interface ImportResult {
  title: string;
  html: string;
  /** Non-fatal notes surfaced to the user, e.g. dropped images. */
  warnings: string[];
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function extensionOf(filename: string) {
  const m = /\.[^.]+$/.exec(filename.toLowerCase());
  return m ? m[0] : "";
}

function titleFromFilename(filename: string) {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return (base || "Imported document").slice(0, 200);
}

function firstHeading(html: string): string | null {
  const m = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (!m) return null;
  const text = m[1].replace(/<[^>]+>/g, "").trim();
  return text ? text.slice(0, 200) : null;
}

/** Plain text: blank lines separate paragraphs, single newlines become <br>. */
export function textToHtml(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * Converts an uploaded file to sanitized editor HTML. Pure function of
 * (filename, bytes) so it is easy to unit test and reuse for both
 * "upload as new document" and "insert file into current document".
 */
export async function convertUpload(filename: string, bytes: Buffer): Promise<ImportResult> {
  if (bytes.length === 0) throw badRequest("That file is empty.");
  if (bytes.length > MAX_UPLOAD_BYTES) throw tooLarge("Files must be 5 MB or smaller.");

  const ext = extensionOf(filename);
  const warnings: string[] = [];
  let html: string;

  switch (ext) {
    case ".txt":
      html = textToHtml(bytes.toString("utf8"));
      break;
    case ".md":
    case ".markdown":
      html = await marked.parse(bytes.toString("utf8"), { gfm: true, breaks: false });
      if (/<img|<table/i.test(html)) warnings.push("Images and tables were simplified to text.");
      break;
    case ".docx": {
      // .docx is a zip container; reject anything that isn't before handing it to the parser.
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw unsupported("That file doesn't look like a valid .docx document.");
      try {
        // mammoth ignores underline and strikethrough unless mapped explicitly.
        const result = await mammoth.convertToHtml({ buffer: bytes }, { styleMap: ["u => u", "strike => s"] });
        html = result.value;
      } catch {
        throw unsupported("We couldn't read that .docx file. Is it password protected or corrupted?");
      }
      if (/<img|<table/i.test(html)) warnings.push("Images and tables were simplified to text.");
      break;
    }
    default:
      throw unsupported(`Unsupported file type "${ext || filename}". Supported: ${SUPPORTED_LABEL}.`);
  }

  const clean = sanitizeDocumentHtml(html);
  if (!clean.replace(/<[^>]+>/g, "").trim()) throw badRequest("We couldn't find any text in that file.");

  return { title: firstHeading(clean) ?? titleFromFilename(filename), html: clean, warnings };
}
