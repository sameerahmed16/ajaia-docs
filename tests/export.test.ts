import { describe, expect, it } from "vitest";
import { htmlToMarkdown } from "@/components/editor/exportMarkdown";

describe("Markdown export", () => {
  it("converts editor HTML to readable Markdown", () => {
    const md = htmlToMarkdown(
      "<h2>Plan</h2><p><strong>Bold</strong>, <em>italic</em>, <s>gone</s>, <u>under</u></p>" +
      "<ul><li><p>one</p></li></ul><ol><li><p>first</p></li></ol>",
    );
    expect(md).toContain("## Plan");
    expect(md).toContain("**Bold**, _italic_, ~~gone~~, under");
    expect(md).toMatch(/-\s+one/);
    expect(md).toMatch(/1\.\s+first/);
  });
});
