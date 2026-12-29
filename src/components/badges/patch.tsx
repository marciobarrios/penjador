import { useId } from "react";
import type { ReactNode } from "react";
import type { BadgeId } from "@/lib/badges";
import { COLORS } from "@/lib/domain";
import { cn } from "@/lib/utils";

/** Outlines of the cloth, each with the line its stitches follow. */
const SHAPES = {
  round: {
    cloth: "M48 4a44 44 0 1 1 0 88 44 44 0 1 1 0-88Z",
    stitches: "M48 10a38 38 0 1 1 0 76 38 38 0 1 1 0-76Z",
  },
  shield: {
    cloth: "M8 8c13-4 27-6 40-6s27 2 40 6v36c0 25-17 41-40 50C25 85 8 69 8 44Z",
    stitches: "M14 13c11-3 23-5 34-5s23 2 34 5v31c0 21-14 35-34 43C28 79 14 65 14 44Z",
  },
  hexagon: {
    cloth: "M48 2 88 25v46L48 94 8 71V25Z",
    stitches: "M48 9 82 28.500v39L48 87 14 67.500v-39Z",
  },
};

const INK = "#1b1b1d";
const CHALK = "#f7f7f4";

const number = (text: string, color: string): ReactNode => (
  <text
    fill={color}
    fontSize={text.length > 2 ? 34 : 44}
    fontWeight="800"
    style={{ fontFamily: "var(--font-heading)" }}
    textAnchor="middle"
    x="48"
    y={text.length > 2 ? 60 : 63}
  >
    {text}
  </text>
);

const star = (x: number, y: number, fill: string) => (
  <path
    d={`M${x} ${y - 7}l2.1 4.6 5 .6-3.7 3.4 1 4.9-4.4-2.500-4.4 2.500 1-4.9-3.7-3.400 5-.600Z`}
    fill={fill}
    key={`${x}-${y}`}
  />
);

const jersey = (x: number, y: number, fill: string) => (
  <path
    d="M7 0c2 3 8 3 10 0l7 3-3 8-3-1v14H6V10l-3 1-3-8Z"
    fill={fill}
    stroke={INK}
    strokeWidth="1.5"
    transform={`translate(${x} ${y})`}
  />
);

const DESIGNS: Record<
  BadgeId,
  { shape: keyof typeof SHAPES; cloth: string; thread: string; motif: (thread: string) => ReactNode }
> = {
  first: {
    shape: "round",
    cloth: COLORS.navy,
    thread: COLORS.yellow,
    motif: (thread) => (
      <path
        d="M43 34a6 6 0 1 1 9 5c-2 1.4-4 2.6-4 6m0 1L24 60c-2.500 1.600-1.400 5 1.600 5h44.800c3 0 4.100-3.400 1.600-5Z"
        fill="none"
        stroke={thread}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4.500"
      />
    ),
  },
  ten: { shape: "round", cloth: COLORS.red, thread: CHALK, motif: (thread) => number("10", thread) },
  fifty: { shape: "round", cloth: COLORS.darkgreen, thread: COLORS.yellow, motif: (thread) => number("50", thread) },
  hundred: { shape: "round", cloth: INK, thread: COLORS.gold, motif: (thread) => number("100", thread) },
  decades: {
    shape: "hexagon",
    cloth: COLORS.maroon,
    thread: CHALK,
    motif: (thread) => (
      <g fill="none" stroke={thread} strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
        <path d="M32 27h32M32 69h32M36 28c0 11 8 15 12 20 4-5 12-9 12-20M36 68c0-11 8-15 12-20 4 5 12 9 12 20" />
        <path d="M43 62h10" />
      </g>
    ),
  },
  countries: {
    shape: "round",
    cloth: COLORS.blue,
    thread: CHALK,
    motif: (thread) => (
      <g fill="none" stroke={thread} strokeWidth="3">
        <circle cx="48" cy="48" r="23" />
        <ellipse cx="48" cy="48" rx="10" ry="23" />
        <path d="M25 48h46M29 36h38M29 60h38" />
      </g>
    ),
  },
  national: {
    shape: "shield",
    cloth: COLORS.skyblue,
    thread: INK,
    motif: (thread) => (
      <g stroke={thread} strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.500">
        <path d="M31 72V23" />
        <path d="M31 25c12-6 20 7 36 1v26c-16 6-24-7-36-1Z" fill={CHALK} />
      </g>
    ),
  },
  loyal: {
    shape: "shield",
    cloth: COLORS.purple,
    thread: COLORS.yellow,
    motif: (thread) => (
      <>
        {[
          [24, 36],
          [36, 29],
          [48, 26],
          [60, 29],
          [72, 36],
        ].map(([x = 0, y = 0]) => star(x, y, thread))}
        <text
          fill={thread}
          fontSize="36"
          fontWeight="800"
          style={{ fontFamily: "var(--font-heading)" }}
          textAnchor="middle"
          x="48"
          y="68"
        >
          5
        </text>
      </>
    ),
  },
  fullSet: {
    shape: "hexagon",
    cloth: COLORS.green,
    thread: CHALK,
    motif: () => (
      <>
        {jersey(17, 34, CHALK)}
        {jersey(55, 34, COLORS.navy)}
        {jersey(36, 43, COLORS.yellow)}
      </>
    ),
  },
  keeper: {
    shape: "shield",
    cloth: COLORS.orange,
    thread: INK,
    motif: (thread) => (
      <g stroke={thread} strokeLinecap="round" strokeLinejoin="round" strokeWidth="3">
        <path
          d="M35 66V52l-9-11c-2-4 3-7 6-4l6 6V26c0-5 7-5 7 0v14-18c0-5 7-5 7 0v18-15c0-5 7-5 7 0v17-9c0-5 7-5 7 0v22c0 6-2 9-4 11Z"
          fill={CHALK}
        />
        <path d="M35 66h27v8H35z" fill={COLORS.yellow} />
      </g>
    ),
  },
  matchWorn: {
    shape: "round",
    cloth: COLORS.brown,
    thread: CHALK,
    motif: (thread) => (
      <>
        <circle cx="48" cy="48" fill={CHALK} r="23" stroke={thread} strokeWidth="2.500" />
        <path d="m48 39 9 6.500-3.400 10.500H42.400L39 45.500Z" fill={INK} />
        <path
          d="M48 39V26M57 45.500l12-4M53.600 56l7.400 10M42.400 56 35 66M39 45.500l-12-4"
          stroke={INK}
          strokeWidth="2.500"
        />
      </>
    ),
  },
  makers: {
    shape: "hexagon",
    cloth: COLORS.yellow,
    thread: INK,
    motif: (thread) => (
      <>
        <path d="M29 30h38v32l-19 11-19-11Z" fill={INK} />
        <text
          fill={CHALK}
          fontSize="34"
          fontWeight="800"
          style={{ fontFamily: "var(--font-heading)" }}
          textAnchor="middle"
          x="48"
          y="60"
        >
          5
        </text>
        <circle cx="48" cy="24" fill="none" r="3" stroke={thread} strokeWidth="2" />
      </>
    ),
  },
};

/** A woven patch. Until it is earned it is blank cloth with the design traced on it. */
export function Patch({ id, isEarned, className }: { id: BadgeId; isEarned: boolean; className?: string }) {
  const weave = useId();
  const design = DESIGNS[id];
  const shape = SHAPES[design.shape];
  return (
    <svg
      aria-hidden="true"
      className={cn("size-20 shrink-0", isEarned && "drop-shadow-sm", className)}
      viewBox="0 0 96 96"
    >
      <pattern height="3" id={weave} patternUnits="userSpaceOnUse" width="3">
        <path d="M0 .5h3" stroke="#fff" strokeOpacity="0.13" />
        <path d="M.5 0v3" stroke="#000" strokeOpacity="0.1" />
      </pattern>
      {isEarned ? (
        <>
          <path d={shape.cloth} fill={design.cloth} stroke="#000" strokeOpacity="0.2" strokeWidth="2" />
          {design.motif(design.thread)}
          <path d={shape.cloth} fill={`url(#${weave})`} />
          <path
            d={shape.stitches}
            fill="none"
            stroke={design.thread}
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <path d={shape.cloth} fill="#e3e6e8" />
          <g className="grayscale" opacity="0.28">
            {design.motif(INK)}
          </g>
          <path d={shape.cloth} fill={`url(#${weave})`} />
          <path d={shape.stitches} fill="none" stroke="#7d838a" strokeDasharray="4 4" strokeWidth="1.500" />
        </>
      )}
    </svg>
  );
}
