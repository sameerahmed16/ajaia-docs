import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { convertUpload } from "@/lib/importers";

/** Builds a minimal, valid .docx in memory (WordprocessingML inside a zip). */
async function makeDocx(bodyXml: string) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

const run = (t: string, props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${t}</w:t></w:r>`;

describe(".docx import", () => {
  it("keeps headings and bold/italic/underline from Word", async () => {
    const docx = await makeDocx(
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run("Interview Notes")}</w:p>` +
      `<w:p>${run("Met ")}${run("three", "<w:b/>")}${run(" partners, ")}${run("mostly", "<w:i/>")}${run(" happy", '<w:u w:val="single"/>')}</w:p>`,
    );
    const res = await convertUpload("notes.docx", docx);
    expect(res.title).toBe("Interview Notes");
    expect(res.html).toContain("<h1>Interview Notes</h1>");
    expect(res.html).toContain("<strong>three</strong>");
    expect(res.html).toContain("<em>mostly</em>");
    expect(res.html).toContain("<u> happy</u>");
  });
});
