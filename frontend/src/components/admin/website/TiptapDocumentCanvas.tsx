"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import FontFamily from "@tiptap/extension-font-family";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Code2,
  Columns2,
  FileCode2,
  HelpCircle,
  Highlighter,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  MousePointerClick,
  PhoneCall,
  Quote,
  Redo2,
  Sparkles,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { tr } from "@/lib/i18n";

// Lightweight FontSize extension built on top of Tiptap TextStyle
const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },
});

export interface ReadyBlockDef {
  id: string;
  label: string;
  description: string;
  keywords: string;
  html: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const CMS_READY_BLOCKS: ReadyBlockDef[] = [
  {
    id: "card-grid",
    label: "Card Grid (3 Cards)",
    description: "Responsive 3-column feature or policy summary cards",
    keywords: "cards grid feature boxes",
    icon: LayoutGrid,
    html: `<div data-cms-block="card-grid"><div><h3>Fast Dispatch</h3><p>Orders are verified and dispatched promptly with live tracking updates.</p></div><div><h3>Buyer Protection</h3><p>Every order is covered by our transparent return and quality guarantee.</p></div><div><h3>Dedicated Support</h3><p>Reach our customer care specialists anytime via email or phone.</p></div></div><p></p>`,
  },
  {
    id: "faq-accordion",
    label: "FAQ Accordion",
    description: "Interactive expandable question & answer block",
    keywords: "faq accordion question answer details",
    icon: HelpCircle,
    html: `<details open><summary>How long does processing or review take?</summary><p>Most requests are reviewed within 1–2 business days, and you will receive an email confirmation as soon as an update is ready.</p></details><details><summary>How can I contact the support team?</summary><p>Visit our Contact Us page or reply directly to your order confirmation email with your reference number.</p></details><p></p>`,
  },
  {
    id: "callout",
    label: "Callout Notice",
    description: "Highlighted accent notice box for important policies",
    keywords: "callout alert notice highlight box",
    icon: MessageSquare,
    html: `<div data-cms-block="callout"><p><strong>Important Notice:</strong> Keep your order number and invoice handy when submitting a support or return request.</p></div><p></p>`,
  },
  {
    id: "contact-cards",
    label: "Contact Cards",
    description: "Direct support email, phone, and hours cards",
    keywords: "contact support phone email cards",
    icon: PhoneCall,
    html: `<div data-cms-block="card-grid"><div><h3>Email Support</h3><p>support@ecomercenext.com — Replies within 24 hours.</p></div><div><h3>Phone Helpline</h3><p>+880 1700-000000 — Sat–Thu, 9:00 AM – 8:00 PM.</p></div></div><p></p>`,
  },
  {
    id: "columns",
    label: "2-Column Layout",
    description: "Side-by-side structured content columns",
    keywords: "columns two split layout",
    icon: Columns2,
    html: `<div data-cms-block="columns"><div><h3>Column One</h3><p>Add key policy highlights, eligibility rules, or product care details here.</p></div><div><h3>Column Two</h3><p>Add supporting steps, timelines, or helpful customer links here.</p></div></div><p></p>`,
  },
  {
    id: "cta-button",
    label: "Action Button",
    description: "Accent-styled call-to-action link button",
    keywords: "button cta link action",
    icon: MousePointerClick,
    html: `<p><a href="/contact-us" data-cms-button="true">Contact Support</a></p><p></p>`,
  },
];

interface TiptapDocumentCanvasProps {
  value: string;
  onChange: (html: string) => void;
  dir?: "ltr" | "rtl";
  placeholder?: string;
  sourceMode: boolean;
  onToggleSourceMode: () => void;
}

export function detectUnsupportedHtml(html: string): string[] {
  if (!html) return [];
  const warnings: string[] = [];
  if (/<(script|iframe|object|embed|form|style)\b/i.test(html)) {
    warnings.push("Unsafe/script tags (<script>, <iframe>, <style>, or <form>) will be stripped on save.");
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    warnings.push("Inline JavaScript event attributes (onclick/onload/etc.) will be stripped on save.");
  }
  if (/<(details|summary)\b/i.test(html) || /data-cms-block=/i.test(html)) {
    warnings.push("Custom HTML blocks (<details> or data-cms-block) are preserved best in HTML Source mode.");
  }
  return warnings;
}

export function TiptapDocumentCanvas({
  value,
  onChange,
  dir = "ltr",
  placeholder,
  sourceMode,
  onToggleSourceMode,
}: TiptapDocumentCanvasProps) {
  const [blocksMenuOpen, setBlocksMenuOpen] = useState(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIndex, setSlashIndex] = useState(0);
  const lastEmittedRef = useRef<string>(value);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      FontSize,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: "noopener noreferrer" },
      }),
      Image.configure({
        inline: false,
        HTMLAttributes: { class: "rounded-2xl max-w-full h-auto my-4" },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder:
          placeholder ||
          tr('Start writing your page, or type "/" for headings, tables, and ready blocks...'),
      }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class: "cms-prose tiptap-doc-canvas min-h-[540px] max-w-none outline-none focus:outline-none",
        dir,
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      lastEmittedRef.current = html;
      onChange(html);

      // Detect "/" slash command in current text block
      const { $from } = ed.state.selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
      const match = /(?:^|\s)\/([a-z0-9-]*)$/i.exec(textBefore);
      if (match) {
        setSlashOpen(true);
        setSlashQuery(match[1].toLowerCase());
        setSlashIndex(0);
      } else {
        setSlashOpen(false);
      }
    },
  });

  // Sync external value changes (language switch, version restore, HTML source edit)
  useEffect(() => {
    if (!editor || sourceMode) return;
    if (value !== lastEmittedRef.current && value !== editor.getHTML()) {
      lastEmittedRef.current = value;
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [value, editor, sourceMode]);

  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute("dir", dir);
  }, [editor, dir]);

  const insertHtmlBlock = useCallback(
    (html: string) => {
      if (sourceMode) {
        onChange(value ? `${value}\n\n${html}` : html);
        setBlocksMenuOpen(false);
        return;
      }
      if (!editor) return;
      editor.chain().focus().insertContent(html).run();
      setBlocksMenuOpen(false);
    },
    [editor, onChange, sourceMode, value]
  );

  // Move current top-level block up or down (block reordering)
  const moveCurrentBlock = useCallback(
    (direction: -1 | 1) => {
      if (!editor) return;
      const { state, view } = editor;
      const { $from } = state.selection;
      if ($from.depth < 1) return;
      const index = $from.index(0);
      const doc = state.doc;
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= doc.childCount) return;

      const node = doc.child(index);
      const startPos = $from.before(1);
      const endPos = $from.after(1);

      let trTx = state.tr.delete(startPos, endPos);
      const mappedDoc = trTx.doc;
      let insertPos = 0;
      for (let i = 0; i < targetIndex; i += 1) {
        insertPos += mappedDoc.child(i).nodeSize;
      }
      trTx = trTx.insert(insertPos, node);
      view.dispatch(trTx.scrollIntoView());
      editor.commands.focus();
    },
    [editor]
  );

  const slashItems = useMemo(() => {
    const base = [
      {
        id: "h2",
        label: tr("Heading 2"),
        description: tr("Major section heading (appears in Table of Contents)"),
        keywords: "h2 heading title section",
        run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: "h3",
        label: tr("Heading 3"),
        description: tr("Subsection heading"),
        keywords: "h3 subheading",
        run: () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: "bullet",
        label: tr("Bullet List"),
        description: tr("Create an unordered bulleted list"),
        keywords: "list bullet ul",
        run: () => editor?.chain().focus().toggleBulletList().run(),
      },
      {
        id: "table",
        label: tr("Table (3×3)"),
        description: tr("Insert a structured comparison or pricing table"),
        keywords: "table grid rows",
        run: () => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        id: "divider",
        label: tr("Divider Line"),
        description: tr("Insert a horizontal rule between sections"),
        keywords: "hr divider line separator",
        run: () => editor?.chain().focus().setHorizontalRule().run(),
      },
      ...CMS_READY_BLOCKS.map((b) => ({
        id: b.id,
        label: tr(b.label),
        description: tr(b.description),
        keywords: b.keywords,
        run: () => editor?.chain().focus().insertContent(b.html).run(),
      })),
    ];
    if (!slashQuery) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(slashQuery) ||
        item.keywords.toLowerCase().includes(slashQuery)
    );
  }, [editor, slashQuery]);

  const executeSlashItem = useCallback(
    (item: (typeof slashItems)[number]) => {
      if (!editor) return;
      const { $from } = editor.state.selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
      const match = /\/([a-z0-9-]*)$/i.exec(textBefore);
      if (match) {
        const from = $from.pos - match[0].length;
        editor.chain().focus().deleteRange({ from, to: $from.pos }).run();
      }
      setSlashOpen(false);
      item.run();
    },
    [editor]
  );

  const handleSetLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes("link").href || "";
    const url = window.prompt(tr("Enter link URL (https:// or /path):"), prev);
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const applyFontSize = (size: string) => {
    if (!editor) return;
    if (!size) {
      editor.chain().focus().unsetMark("textStyle").run();
      return;
    }
    editor.chain().focus().setMark("textStyle", { fontSize: size }).run();
  };

  const toolBtn = (active?: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-lg border text-xs transition active:scale-[0.95] cursor-pointer ${
      active
        ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
        : "border-transparent text-[var(--admin-ink)] hover:border-[var(--admin-line)] hover:bg-[var(--admin-bg)]"
    }`;

  return (
    <div className="flex flex-col">
      {/* Sticky Google Docs-Style Formatting Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-1 border-b border-[var(--admin-line)] bg-[var(--admin-card)]/95 px-3 py-2 backdrop-blur-md">
        {!sourceMode && editor && (
          <>
            {/* Undo / Redo */}
            <button
              type="button"
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!editor.can().undo()}
              title={tr("Undo")}
              className={`${toolBtn()} disabled:opacity-35`}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!editor.can().redo()}
              title={tr("Redo")}
              className={`${toolBtn()} disabled:opacity-35`}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-5 w-px bg-[var(--admin-line)]" />

            {/* Headings Dropdown */}
            <select
              aria-label={tr("Heading level")}
              value={
                editor.isActive("heading", { level: 1 })
                  ? "1"
                  : editor.isActive("heading", { level: 2 })
                    ? "2"
                    : editor.isActive("heading", { level: 3 })
                      ? "3"
                      : "p"
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v === "p") editor.chain().focus().setParagraph().run();
                else editor.chain().focus().toggleHeading({ level: Number(v) as 1 | 2 | 3 }).run();
              }}
              className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-2 text-[11px] font-bold text-[var(--admin-ink)]"
            >
              <option value="p">{tr("Normal text")}</option>
              <option value="1">{tr("Heading 1")}</option>
              <option value="2">{tr("Heading 2")}</option>
              <option value="3">{tr("Heading 3")}</option>
            </select>

            {/* Font Family */}
            <select
              aria-label={tr("Font family")}
              value={editor.getAttributes("textStyle").fontFamily || ""}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) editor.chain().focus().unsetFontFamily().run();
                else editor.chain().focus().setFontFamily(v).run();
              }}
              className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-2 text-[11px] font-semibold text-[var(--admin-ink)]"
            >
              <option value="">{tr("Default Font")}</option>
              <option value="'Baloo 2', 'Baloo Da 2', sans-serif">Baloo</option>
              <option value="'Hind Siliguri', sans-serif">Hind Siliguri</option>
              <option value="'IBM Plex Sans Arabic', sans-serif">IBM Plex Arabic</option>
              <option value="ui-monospace, monospace">Monospace</option>
            </select>

            {/* Font Size */}
            <select
              aria-label={tr("Font size")}
              value={editor.getAttributes("textStyle").fontSize || ""}
              onChange={(e) => applyFontSize(e.target.value)}
              className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-2 text-[11px] font-semibold text-[var(--admin-ink)]"
            >
              <option value="">{tr("Size")}</option>
              <option value="13px">13px</option>
              <option value="15px">15px</option>
              <option value="16px">16px</option>
              <option value="18px">18px</option>
              <option value="22px">22px</option>
              <option value="28px">28px</option>
            </select>

            <span className="mx-1 h-5 w-px bg-[var(--admin-line)]" />

            {/* Inline Marks */}
            <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} title={tr("Bold")} className={toolBtn(editor.isActive("bold"))}>
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} title={tr("Italic")} className={toolBtn(editor.isActive("italic"))}>
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleUnderline().run()} title={tr("Underline")} className={toolBtn(editor.isActive("underline"))}>
              <UnderlineIcon className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleStrike().run()} title={tr("Strikethrough")} className={toolBtn(editor.isActive("strike"))}>
              <Strikethrough className="h-3.5 w-3.5" />
            </button>

            {/* Text & Highlight Color */}
            <label
              title={tr("Text color")}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-line)] px-1.5 text-[11px] font-bold"
            >
              <span>A</span>
              <input
                type="color"
                value={editor.getAttributes("textStyle").color || "#0f172a"}
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label
              title={tr("Highlight background")}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-line)] px-1.5 text-[11px]"
            >
              <Highlighter className="h-3.5 w-3.5" />
              <input
                type="color"
                defaultValue="#fef08a"
                onChange={(e) => editor.chain().focus().toggleHighlight({ color: e.target.value }).run()}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>

            <span className="mx-1 h-5 w-px bg-[var(--admin-line)]" />

            {/* Alignment */}
            <button type="button" onClick={() => editor.chain().focus().setTextAlign("left").run()} title={tr("Align left")} className={toolBtn(editor.isActive({ textAlign: "left" }))}>
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().setTextAlign("center").run()} title={tr("Align center")} className={toolBtn(editor.isActive({ textAlign: "center" }))}>
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().setTextAlign("right").run()} title={tr("Align right")} className={toolBtn(editor.isActive({ textAlign: "right" }))}>
              <AlignRight className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().setTextAlign("justify").run()} title={tr("Justify")} className={toolBtn(editor.isActive({ textAlign: "justify" }))}>
              <AlignJustify className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-5 w-px bg-[var(--admin-line)]" />

            {/* Lists, Quote, Divider, Link, Image, Table */}
            <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} title={tr("Bullet list")} className={toolBtn(editor.isActive("bulletList"))}>
              <List className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} title={tr("Numbered list")} className={toolBtn(editor.isActive("orderedList"))}>
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} title={tr("Quote")} className={toolBtn(editor.isActive("blockquote"))}>
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().setHorizontalRule().run()} title={tr("Divider")} className={toolBtn()}>
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={handleSetLink} title={tr("Insert link")} className={toolBtn(editor.isActive("link"))}>
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <ImagePickButton
              label={tr("Image")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] cursor-pointer"
              onSelect={(file) => {
                editor.chain().focus().setImage({ src: file.url, alt: file.name || "" }).run();
              }}
            />
            <button
              type="button"
              onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
              title={tr("Insert table")}
              className={toolBtn(editor.isActive("table"))}
            >
              <TableIcon className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-5 w-px bg-[var(--admin-line)]" />

            {/* Move Block Up / Down */}
            <button type="button" onClick={() => moveCurrentBlock(-1)} title={tr("Move block up")} className={toolBtn()}>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => moveCurrentBlock(1)} title={tr("Move block down")} className={toolBtn()}>
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {/* Ready Blocks Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setBlocksMenuOpen((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-accent-strong)]/40 bg-[var(--admin-accent-soft)] px-2.5 text-[11px] font-extrabold text-[var(--admin-accent-strong)] transition active:scale-[0.97] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {tr("Ready Blocks")}
          </button>

          {blocksMenuOpen && (
            <div className="absolute start-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2 shadow-xl">
              {CMS_READY_BLOCKS.map((block) => {
                const Icon = block.icon;
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => insertHtmlBlock(block.html)}
                    className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-start transition hover:bg-[var(--admin-bg)] cursor-pointer"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[var(--admin-ink)]">{tr(block.label)}</span>
                      <span className="block text-[10px] text-[var(--admin-muted)]">{tr(block.description)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* HTML Source Toggle */}
        <button
          type="button"
          onClick={onToggleSourceMode}
          className={`ms-auto inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition cursor-pointer ${
            sourceMode
              ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
              : "border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
          }`}
        >
          {sourceMode ? <FileCode2 className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
          {sourceMode ? tr("Visual Editor") : tr("HTML Source")}
        </button>
      </div>

      {/* Table Context Actions when cursor is inside a table */}
      {!sourceMode && editor?.isActive("table") && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-1.5 text-[11px]">
          <span className="font-bold text-[var(--admin-muted)]">{tr("Table:")}</span>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="rounded-md bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">+ {tr("Row")}</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="rounded-md bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">+ {tr("Column")}</button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="rounded-md bg-white px-2 py-0.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer">{tr("Delete Row")}</button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="rounded-md bg-white px-2 py-0.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer">{tr("Delete Col")}</button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer">{tr("Delete Table")}</button>
        </div>
      )}

      {/* A4-Like Document Studio Desk */}
      <div className="relative flex-1 bg-[#F1EFEA] p-4 sm:p-8">
        {sourceMode ? (
          <div className="mx-auto max-w-[820px] overflow-hidden rounded-2xl border border-slate-300 bg-slate-950 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-[11px] font-bold text-slate-400">
              <span>{tr("Raw HTML Source (Sanitized automatically on server save)")}</span>
              <span className="font-mono uppercase">{dir}</span>
            </div>
            <textarea
              rows={22}
              dir={dir}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="w-full resize-y bg-slate-950 p-5 font-mono text-xs leading-relaxed text-emerald-300 outline-none"
              placeholder="<h2>Section Heading</h2><p>Write clean HTML here...</p>"
            />
          </div>
        ) : (
          <div
            className="relative mx-auto max-w-[820px] rounded-2xl border border-slate-200/90 bg-white px-6 py-8 shadow-[0_12px_40px_rgba(15,23,42,0.08)] sm:px-12 sm:py-12"
            onKeyDown={(e) => {
              if (!slashOpen || slashItems.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSlashIndex((i) => (i + 1) % slashItems.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSlashIndex((i) => (i - 1 + slashItems.length) % slashItems.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                executeSlashItem(slashItems[slashIndex]);
              } else if (e.key === "Escape") {
                setSlashOpen(false);
              }
            }}
          >
            {/* Floating Slash Command Menu */}
            {slashOpen && slashItems.length > 0 && (
              <div className="absolute start-8 top-4 z-30 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl">
                <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {tr("Insert Block")} {slashQuery ? `· /${slashQuery}` : ""}
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {slashItems.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        executeSlashItem(item);
                      }}
                      className={`block w-full rounded-xl px-2.5 py-2 text-start transition cursor-pointer ${
                        i === slashIndex ? "bg-indigo-50 text-indigo-900" : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block text-xs font-bold">{item.label}</span>
                      <span className="block text-[10px] text-slate-500">{item.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <EditorContent editor={editor} />
          </div>
        )}
      </div>
    </div>
  );
}
