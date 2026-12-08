import TurndownService from "turndown";

/** Converts the document's HTML to Markdown and downloads it. */
export function htmlToMarkdown(html: string) {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "_" });
  td.addRule("strike", { filter: ["s", "del"], replacement: (c) => `~~${c}~~` });
  // Markdown has no underline; keep the text, drop the mark.
  td.addRule("underline", { filter: ["u"], replacement: (c) => c });
  return td.turndown(html);
}

export function downloadMarkdown(title: string, html: string) {
  const md = `# ${title}\n\n${htmlToMarkdown(html)}\n`;
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "document"}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
