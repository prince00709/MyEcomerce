"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { tr } from "@/lib/i18n";

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

export function TagInput({
  tags,
  onChange,
  placeholder = tr("Type and hit enter to add a tag"),
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/,+$/, "");
    if (!cleaned) return;
    if (!tags.includes(cleaned)) {
      onChange([...tags, cleaned]);
    }
    setDraft("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === "Backspace" && !draft && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-[var(--sg-border)] bg-white px-2.5 py-1.5 focus-within:border-[var(--sg-red)] focus-within:ring-2 focus-within:ring-[var(--sg-red)]/15">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            className="text-slate-400 hover:text-red-600"
            aria-label={tr("Remove {tag}", { tag: tag })}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => addTag(draft)}
        placeholder={tags.length === 0 ? placeholder : tr("Add tag...")}
        className="min-w-[140px] flex-1 bg-transparent py-1 text-sm text-[var(--sg-ink)] placeholder:text-[var(--sg-subtle)] focus:outline-none"
      />
    </div>
  );
}
