"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";

/**
 * Strip markdown syntax into clean plain text for compact one-line list previews.
 */
export function stripMarkdownToPlainText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^---+$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Safely parse inline markdown (**bold**, *italic*, `code`) into React nodes without dangerouslySetInnerHTML.
 */
function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-bold text-[#0E1015]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`c-${key++}`}
          className="rounded bg-[#F0F2F6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0E1015]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${key++}`} className="italic text-[#3F444E]">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

interface AiFormattedMessageProps {
  content: string;
  compact?: boolean;
  className?: string;
}

/**
 * Renders AI Assistant responses cleanly as structured headings, paragraphs,
 * bullet/numbered lists, OEM/SKU code pills, dividers, and safety alert callouts.
 */
export function AiFormattedMessage({
  content,
  compact = false,
  className = "",
}: AiFormattedMessageProps) {
  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul
          key={`ul-${blockKey++}`}
          className={`list-disc space-y-1 ps-5 ${compact ? "text-xs" : "text-[13px]"} text-[#1F2937]`}
        >
          {listItems}
        </ul>
      );
      listItems = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === "") {
      flushList();
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      flushList();
      blocks.push(<hr key={`hr-${blockKey++}`} className="my-2 border-[#E2E5EC]" />);
      continue;
    }

    // Safety callout line
    if (/^(\*\*)?(CRITICAL SAFETY WARNING|SAFETY NOTICE|تنبيه سلامة|تحذير سلامة)/i.test(trimmed)) {
      flushList();
      const isCritical = /CRITICAL SAFETY WARNING/i.test(trimmed);
      blocks.push(
        <div
          key={`safe-${blockKey++}`}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            isCritical
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-amber-300 bg-amber-50 text-amber-950"
          }`}
        >
          <ShieldAlert
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
              isCritical ? "text-red-600" : "text-amber-700"
            }`}
          />
          <div>{renderInline(trimmed)}</div>
        </div>
      );
      continue;
    }

    // Headings (### / ## / #)
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      // Clean robotic numbered prefixes like "(1) " or "1. " for natural readability
      const cleanHeading = headingMatch[1].replace(/^\(?\d+[.)]\s*/, "");
      blocks.push(
        <h4
          key={`h-${blockKey++}`}
          className={`${
            compact ? "mt-2 text-xs" : "mt-3 text-[13px]"
          } font-extrabold text-[#0E1015] first:mt-0`}
        >
          {renderInline(cleanHeading)}
        </h4>
      );
      continue;
    }

    // Bullet or numbered list item
    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(
        <li key={`li-${blockKey++}`} className="leading-relaxed">
          {renderInline(bulletMatch[1])}
        </li>
      );
      continue;
    }

    // Regular paragraph
    flushList();
    blocks.push(
      <p
        key={`p-${blockKey++}`}
        className={`${compact ? "text-xs" : "text-[13px]"} leading-relaxed text-[#1F2937]`}
      >
        {renderInline(trimmed)}
      </p>
    );
  }

  flushList();

  return (
    <div data-testid="ai-formatted-message" className={`space-y-2 ${className}`}>
      {blocks}
    </div>
  );
}
