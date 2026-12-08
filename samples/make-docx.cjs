// Builds a small but real .docx (headings, bold/italic/underline, bullets) for import testing.
const JSZip = require("jszip");
const fs = require("fs");
const p = (text, style, runs) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${runs ?? `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`}</w:p>`;
const r = (t, props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const body = [
  p("Customer Interview Notes", "Heading1"),
  p("", null, r("Interviewed ") + r("three", "<w:b/>") + r(" design partners. ") + r("Key theme:", "<w:i/>") + r(" onboarding friction.", "<w:u w:val=\"single\"/>")),
  p("Top requests", "Heading2"),
  p("Faster sharing", "ListBullet"),
  p("Offline drafts", "ListBullet"),
  p("Import from Word", "ListBullet"),
].join("");
const zip = new JSZip();
zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
zip.generateAsync({ type: "nodebuffer" }).then((b) => fs.writeFileSync(process.argv[2], b));
