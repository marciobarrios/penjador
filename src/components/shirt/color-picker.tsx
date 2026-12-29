"use client";

import { useTranslations } from "next-intl";
import { COLOR_NAMES, COLORS } from "@/lib/domain";
import type { Color } from "@/lib/domain";
import { cn } from "@/lib/utils";

const MAX = 3;

/** Up to three colours, in order: the first one is the shirt's main colour. */
export function ColorPicker({
  value,
  onChange,
  label,
}: {
  value: ReadonlyArray<Color>;
  onChange: (colors: Array<Color>) => void;
  label: string;
}) {
  const t = useTranslations("common.color");
  return (
    <div aria-label={label} className="flex flex-wrap gap-1.5" role="group">
      {COLOR_NAMES.map((color) => {
        const position = value.indexOf(color);
        const isChosen = position !== -1;
        return (
          <button
            aria-label={t(color)}
            aria-pressed={isChosen}
            className={cn(
              "flex size-9 items-center justify-center rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40",
              isChosen && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
            )}
            disabled={!isChosen && value.length >= MAX}
            key={color}
            onClick={() => onChange(isChosen ? value.filter((chosen) => chosen !== color) : [...value, color])}
            style={{ backgroundColor: COLORS[color] }}
            title={t(color)}
            type="button"
          >
            {isChosen && (
              <span className="rounded-full bg-card px-1.5 font-semibold text-foreground text-xs">{position + 1}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
