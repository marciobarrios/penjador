import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The wire of the hook, drawn for a tube that goes from y = 12 to y = 22, which is where `rail-tube top-3` puts it.
 * It comes down in front of the tube at the tip and goes behind it on the way to the hanger, so that part is left out.
 */
function HookWire() {
  return (
    <>
      <path d="M30.6 22C29.4 30 20 29.5 20 39V60" />
      <path d="M10 28V20A10 10 0 0 1 26.3 12.2" />
    </>
  );
}

function Hook() {
  return (
    <svg
      aria-hidden="true"
      className="hung-hook text-steel"
      fill="none"
      height="60"
      stroke="currentColor"
      strokeWidth="3.5"
      viewBox="0 0 40 60"
      width="40"
    >
      <HookWire />
    </svg>
  );
}

/** Shoulders that fill the shirt from inside. Drawn 160 wide, with the hook's wire coming in at the top centre. */
export const SHOULDERS =
  "M80 0c-3 0-5 2-6 5C54 9 26 17 5 29c-6 4-3 11 4 8C32 27 56 19 80 17c24 2 48 10 71 20 7 3 10-4 4-8C134 17 106 9 86 5c-1-3-3-5-6-5Z";

function Shoulders() {
  return (
    <svg aria-hidden="true" className="hung-shoulders text-steel" fill="currentColor" viewBox="0 0 160 40">
      <path d={SHOULDERS} />
    </svg>
  );
}

/**
 * Something hanging from the rail. A shirt covers the shoulders of its hanger; a photo that could not be cut out is a
 * print held by a clip. Its size comes from `--shirt-width`, `--shirt-height` and the proportions of what hangs.
 */
export function Hung({
  ratio,
  from,
  children,
}: {
  /** Width divided by height. */
  ratio: number;
  /** "drawing" when the garment draws the shoulders itself, between its back and its front. */
  from: "shoulders" | "drawing" | "clip";
  children: ReactNode;
}) {
  const style: CSSProperties & Record<"--ratio", number> = { "--ratio": ratio };
  return (
    <span className="hung" style={style}>
      <Hook />
      <span className="hung-garment">
        {from === "shoulders" && <Shoulders />}
        {children}
        {from === "clip" && <span aria-hidden="true" className="hung-clip" />}
      </span>
    </span>
  );
}

/** An empty hanger, for pages where something is missing. */
export function Hanger({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("text-steel", className)}
      fill="none"
      height="110"
      stroke="currentColor"
      strokeWidth="3.5"
      viewBox="0 0 200 110"
      width="200"
    >
      <g transform="translate(80 0)">
        <HookWire />
      </g>
      <g fill="currentColor" stroke="none" transform="translate(4 57) scale(1.2)">
        <path d={SHOULDERS} />
      </g>
    </svg>
  );
}
