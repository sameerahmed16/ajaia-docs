import { describe, expect, it } from "vitest";
import { convertUpload, textToHtml } from "@/lib/importers";
import { AppError } from "@/lib/errors";

const buf = (s: string) => Buffer.from(s, "utf8");

describe("file import", () => {
  it("turns Markdown into editor formatting and uses the first H1 as the title", async () => {
    const md = "# Launch notes\n\nSome **bold** and _italic_ text.\n\n- one\n- two\n\n1. first\n2. second\n";
    const res = await convertUpload("notes.md", buf(md));
    expect(res.title).toBe("Launch notes");
    expect(res.html).toContain("<h1>Launch notes</h1>");
    expect(res.html).toContain("<strong>bold</strong>");
    expect(res.html).toContain("<em>italic</em>");
    expect(res.html).toMatch(/<ul>\s*<li>one<\/li>/);
    expect(res.html).toMatch(/<ol>\s*<li>first<\/li>/);
  });

  it("escapes plain text and keeps paragraph breaks", async () => {
    expect(textToHtml("a <b>\nline2\n\npara 2")).toBe("<p>a &lt;b&gt;<br>line2</p><p>para 2</p>");
    const res = await convertUpload("meeting_notes.txt", buf("hello"));
    expect(res.title).toBe("meeting notes");
  });

  it("strips dangerous HTML embedded in Markdown", async () => {
    const res = await convertUpload("x.md", buf("hi <script>alert(1)</script> <img src=x onerror=alert(1)>"));
    expect(res.html).not.toMatch(/script|onerror|<img/);
  });

  it("rejects unsupported, empty, and fake .docx files with clear errors", async () => {
    const statusOf = (p: Promise<unknown>) => p.then(() => 0, (e: AppError) => e.status);
    expect(await statusOf(convertUpload("photo.png", buf("x")))).toBe(415);
    expect(await statusOf(convertUpload("empty.txt", Buffer.alloc(0)))).toBe(400);
    expect(await statusOf(convertUpload("fake.docx", buf("not a zip")))).toBe(415);
    expect(await statusOf(convertUpload("big.txt", Buffer.alloc(5 * 1024 * 1024 + 1, 97)))).toBe(413);
  });
});
