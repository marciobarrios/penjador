import { useId } from "react";
import type { ReactNode } from "react";
import { COLORS } from "@/lib/domain";
import type { Color, Pattern } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { SHOULDERS } from "./hanger";

const BODY = "M77 14C88 42 152 42 163 14l30 10 41 50-31 31-17-15 2 152c-44 9-92 9-136 0l2-152-17 15L6 74l41-50Z";
const LEFT_SLEEVE = "M47 24 6 74l31 31 17-15 6-56Z";
const RIGHT_SLEEVE = "M193 24l41 50-31 31-17-15-6-56Z";
const COLLAR = "M77 14C88 42 152 42 163 14l8 4c-14 37-88 37-102 0Z";
/** What shows through the neck: the inside of the back, and its collar. */
const INSIDE = "M77 14C92 8 148 8 163 14 152 42 88 42 77 14Z";
const BACK_COLLAR = "M77 14C92 8 148 8 163 14c-14 7-72 7-86 0Z";

/** Width divided by height. */
export const ART_RATIO = 240 / 256;

function range(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

function shapes(pattern: Pattern, second: string): ReactNode {
  switch (pattern) {
    case "solid":
      return null;
    case "stripes":
      return range(5).map((index) => (
        <rect fill={second} height="250" key={index} width="20" x={22 + index * 44} y="0" />
      ));
    case "pinstripes":
      return range(16).map((index) => (
        <rect fill={second} height="250" key={index} width="2" x={6 + index * 15} y="0" />
      ));
    case "hoops":
      return range(5).map((index) => (
        <rect fill={second} height="25" key={index} width="240" x="0" y={26 + index * 50} />
      ));
    case "halves":
      return <rect fill={second} height="250" width="120" x="120" y="0" />;
    case "quarters":
      return (
        <>
          <rect fill={second} height="125" width="120" x="120" y="0" />
          <rect fill={second} height="125" width="120" x="0" y="125" />
        </>
      );
    case "sash":
      return <path d="M40 20h42l118 190v45Z" fill={second} />;
    case "band":
      return <rect fill={second} height="44" width="240" x="0" y="96" />;
    case "checks":
      return range(8).flatMap((row) =>
        range(4).map((column) => (
          <rect
            fill={second}
            height="32"
            key={`${row}-${column}`}
            width="32"
            x={column * 64 + (row % 2) * 32 - 8}
            y={row * 32}
          />
        )),
      );
    case "sleeves":
      return (
        <>
          <path d={LEFT_SLEEVE} fill={second} />
          <path d={RIGHT_SLEEVE} fill={second} />
        </>
      );
  }
}

type KitArtProps = {
  colors: ReadonlyArray<Color>;
  pattern: Pattern;
  title?: string;
  className?: string;
  /** Draws the shoulders of a hanger inside, for shirts on a rail. */
  hanger?: boolean;
};

/** A drawing of a shirt from its colours, for shirts without a photo. No crests or brands on purpose. */
export function KitArt(props: KitArtProps) {
  return <KitDrawing {...props} clip={useId()} />;
}

/** The same drawing without hooks, to render it into share pictures. `clip` must be unique on the page. */
export function KitDrawing({
  colors,
  pattern,
  title,
  className,
  clip,
  hanger = false,
}: KitArtProps & { clip: string }) {
  const main = COLORS[colors[0] ?? "grey"];
  const second = COLORS[colors[1] ?? (colors[0] === "white" ? "grey" : "white")];
  const trim = COLORS[colors[2] ?? colors[1] ?? (colors[0] === "white" ? "grey" : "white")];
  return (
    <svg
      aria-hidden={title === undefined}
      aria-label={title}
      className={cn("h-full w-auto max-w-full", className)}
      role={title === undefined ? undefined : "img"}
      viewBox="0 0 240 256"
    >
      <clipPath id={clip}>
        <path d={BODY} />
      </clipPath>
      <path d={INSIDE} fill={main} />
      <path d={INSIDE} fill="#000" fillOpacity="0.28" />
      <path d={BACK_COLLAR} fill={trim} stroke="#000" strokeOpacity="0.18" />
      <path d={BACK_COLLAR} fill="#000" fillOpacity="0.14" />
      {hanger && (
        <g className="fill-steel" transform="translate(52 2) scale(0.85)">
          <path d={SHOULDERS} />
        </g>
      )}
      <g clipPath={`url(#${clip})`}>
        <rect fill={main} height="256" width="240" />
        {shapes(pattern, second)}
        <path
          d="M60 60c10 60 4 120-4 190M182 70c-12 50-8 110 4 176M120 150c-14 30-20 60-22 100"
          fill="none"
          stroke="#000"
          strokeOpacity="0.09"
          strokeWidth="7"
        />
        <path d="M54 90 60 34M186 90l-6-56" fill="none" stroke="#000" strokeOpacity="0.22" strokeWidth="1.5" />
        <path d="M6 74l31 31M234 74l-31 31" stroke={trim} strokeWidth="13" />
      </g>
      <path d={COLLAR} fill={trim} stroke="#000" strokeOpacity="0.18" />
      <path d={BODY} fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="1.5" />
    </svg>
  );
}
