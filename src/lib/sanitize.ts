import sanitizeHtml from "sanitize-html";

/**
 * Server-side allowlist for document HTML. Every write path (editor saves,
 * file imports) goes through this, so stored content can only contain the
 * formatting the editor actually supports. Scripts, event handlers, iframes,
 * inline styles other than text-align, and javascript: URLs are dropped.
 */
const ALIGN = [/^(left|right|center|justify)$/];

export function sanitizeDocumentHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "h1", "h2", "h3", "strong", "b", "em", "i", "u", "s", "strike",
      "ul", "ol", "li", "blockquote", "pre", "code", "hr", "a",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      p: ["style"],
      h1: ["style"],
      h2: ["style"],
      h3: ["style"],
      ol: ["start"],
    },
    allowedStyles: { "*": { "text-align": ALIGN } },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      // Imported .docx/.md can contain deeper headings; fold them into what the editor supports.
      h4: "h3",
      h5: "h3",
      h6: "h3",
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer", target: "_blank" }),
    },
  }).trim();
}
