"use client";

import React, { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { MediaLibraryModal, type MediaLibraryFile } from "@/components/media/MediaLibraryModal";

interface ImagePickButtonProps {
  label: string;
  className?: string;
  disabled?: boolean;
  onSelect: (file: MediaLibraryFile) => void;
}

export function ImagePickButton({ label, className, disabled, onSelect }: ImagePickButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={
          className ||
          "inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        }
      >
        <ImageIcon className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
      <MediaLibraryModal
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={(files) => {
          const file = files[0];
          if (file) onSelect(file);
          setOpen(false);
        }}
      />
    </>
  );
}
