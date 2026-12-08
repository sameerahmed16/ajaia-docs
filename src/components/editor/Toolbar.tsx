"use client";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

const I = {
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  redo: <path d="m15 14 5-5-5-5m5 5H9.5a5.5 5.5 0 0 0 0 11H13" />,
  bullet: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></>,
  ordered: <><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 4.5h1.2V9M3.6 9h2.6M3.6 14.2c.3-.7 2.6-.9 2.6.6 0 1.1-2.6 2-2.6 3.7h2.7" strokeWidth="1.4" /></>,
  quote: <path d="M7 7H5a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h3v1a3 3 0 0 1-3 3M17 7h-2a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h3v1a3 3 0 0 1-3 3" />,
  code: <path d="m8 8-4 4 4 4m8-8 4 4-4 4m-5 3 2-14" />,
  link: <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />,
  left: <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  center: <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />,
  right: <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />,
  hr: <path d="M4 12h16" />,
  clear: <path d="M6 4h12M12 4l-4 16M4 20l16-16" />,
};

function Icon({ d }: { d: ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d}
    </svg>
  );
}

function Btn({ label, active, disabled, onClick, children, shortcut }: {
  label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; shortcut?: string;
}) {
  return (
    <button
      type="button"
      className={`tb-btn ${active ? "is-active" : ""}`}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      // Keep the editor's selection when clicking toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="tb-sep" aria-hidden />;

export function Toolbar({ editor }: { editor: Editor }) {
  const c = () => editor.chain().focus();
  const block = editor.isActive("heading", { level: 1 }) ? "h1"
    : editor.isActive("heading", { level: 2 }) ? "h2"
    : editor.isActive("heading", { level: 3 }) ? "h3" : "p";

  function setBlock(v: string) {
    if (v === "p") c().setParagraph().run();
    else c().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
  }

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL (leave empty to remove)", prev ?? "https://");
    if (url === null) return;
    if (url.trim() === "" || url === "https://") return void c().extendMarkRange("link").unsetLink().run();
    if (!/^(https?:\/\/|mailto:)/i.test(url.trim())) return void alert("Links must start with http://, https:// or mailto:");
    c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn label="Undo" shortcut="Ctrl+Z" disabled={!editor.can().undo()} onClick={() => c().undo().run()}><Icon d={I.undo} /></Btn>
      <Btn label="Redo" shortcut="Ctrl+Shift+Z" disabled={!editor.can().redo()} onClick={() => c().redo().run()}><Icon d={I.redo} /></Btn>
      <Sep />
      <select className="tb-select" value={block} onChange={(e) => setBlock(e.target.value)} aria-label="Text style">
        <option value="p">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <Sep />
      <Btn label="Bold" shortcut="Ctrl+B" active={editor.isActive("bold")} onClick={() => c().toggleBold().run()}><b className="tb-glyph">B</b></Btn>
      <Btn label="Italic" shortcut="Ctrl+I" active={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}><i className="tb-glyph tb-serif">I</i></Btn>
      <Btn label="Underline" shortcut="Ctrl+U" active={editor.isActive("underline")} onClick={() => c().toggleUnderline().run()}><u className="tb-glyph">U</u></Btn>
      <Btn label="Strikethrough" shortcut="Ctrl+Shift+S" active={editor.isActive("strike")} onClick={() => c().toggleStrike().run()}><s className="tb-glyph">S</s></Btn>
      <Btn label="Link" shortcut="" active={editor.isActive("link")} onClick={setLink}><Icon d={I.link} /></Btn>
      <Sep />
      <Btn label="Bulleted list" shortcut="Ctrl+Shift+8" active={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}><Icon d={I.bullet} /></Btn>
      <Btn label="Numbered list" shortcut="Ctrl+Shift+7" active={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}><Icon d={I.ordered} /></Btn>
      <Btn label="Quote" active={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}><Icon d={I.quote} /></Btn>
      <Btn label="Code block" active={editor.isActive("codeBlock")} onClick={() => c().toggleCodeBlock().run()}><Icon d={I.code} /></Btn>
      <Btn label="Divider" onClick={() => c().setHorizontalRule().run()}><Icon d={I.hr} /></Btn>
      <Sep />
      <Btn label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => c().setTextAlign("left").run()}><Icon d={I.left} /></Btn>
      <Btn label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => c().setTextAlign("center").run()}><Icon d={I.center} /></Btn>
      <Btn label="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => c().setTextAlign("right").run()}><Icon d={I.right} /></Btn>
      <Sep />
      <Btn label="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}><Icon d={I.clear} /></Btn>
    </div>
  );
}
