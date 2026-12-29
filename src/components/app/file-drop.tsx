"use client";

import { FileUpIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function FileDrop({
  accept,
  label,
  hint,
  onFile,
  disabled = false,
}: {
  accept: string;
  label: string;
  hint: ReactNode;
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-primary/30 border-dashed bg-card px-6 py-12 text-center transition-colors hover:border-primary/60 has-focus-visible:border-primary has-focus-visible:ring-2 has-focus-visible:ring-ring",
        over && "border-primary bg-secondary",
        disabled && "pointer-events-none opacity-60",
      )}
      onDragLeave={() => setOver(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const [file] = event.dataTransfer.files;
        if (file !== undefined) {
          onFile(file);
        }
      }}
    >
      <FileUpIcon aria-hidden="true" className="size-8 text-primary" />
      <span className="font-semibold text-lg">{label}</span>
      <span className="max-w-prose text-muted-foreground text-sm">{hint}</span>
      <input
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file !== undefined) {
            onFile(file);
          }
        }}
        type="file"
      />
    </label>
  );
}
