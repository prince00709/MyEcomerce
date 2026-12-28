"use client";

import React, { useState } from "react";
import { Check, Copy, Eye, EyeOff, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export interface SecretInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  /** Optional callback to reveal a server-masked secret (e.g. when value === "********") */
  onReveal?: () => Promise<string | null>;
  /** Allow copying the current (unmasked) value with one click */
  copyable?: boolean;
}

const MASK_VALUE = "********";

export function SecretInput({
  value,
  onChange,
  placeholder,
  label,
  className,
  inputClassName,
  disabled,
  required,
  autoComplete = "off",
  onReveal,
  copyable = false,
}: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [copied, setCopied] = useState(false);

  const isBulletPlaceholder = Boolean(placeholder && /^[•*·]+$/.test(placeholder.trim()));
  const effectivePlaceholder = visible && isBulletPlaceholder ? tr("Enter secret value...") : placeholder;

  const handleToggle = async () => {
    if (revealing || disabled) return;
    if (!visible && value === MASK_VALUE && onReveal) {
      setRevealing(true);
      try {
        const revealed = await onReveal();
        if (typeof revealed === "string" && revealed.length > 0) {
          onChange(revealed);
        }
      } finally {
        setRevealing(false);
      }
    }
    setVisible((v) => !v);
  };

  const handleCopy = async () => {
    let text = value;
    if (text === MASK_VALUE && onReveal) {
      setRevealing(true);
      try {
        const revealed = await onReveal();
        if (typeof revealed === "string") {
          text = revealed;
          onChange(revealed);
        }
      } finally {
        setRevealing(false);
      }
    }
    if (!text || text === MASK_VALUE) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const field = (
    <div className={cn("relative flex items-center", className)}>
      <Input
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={effectivePlaceholder}
        disabled={disabled}
        required={required}
        autoComplete={autoComplete}
        className={cn(copyable ? "!pe-20" : "!pe-11", inputClassName)}
      />
      <div className="absolute end-1.5 top-1/2 z-20 flex -translate-y-1/2 items-center gap-0.5">
        {copyable && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void handleCopy()}
            disabled={!value || revealing}
            title={copied ? tr("Copied") : tr("Copy value")}
            aria-label={copied ? tr("Copied") : tr("Copy value")}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void handleToggle()}
          disabled={disabled || revealing}
          title={visible ? tr("Hide value") : tr("Show value")}
          aria-label={visible ? tr("Hide value") : tr("Show value")}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
        >
          {revealing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : visible ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );

  if (!label) return field;
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-[var(--sg-ink-2)]">{label}</label>
      {field}
    </div>
  );
}
