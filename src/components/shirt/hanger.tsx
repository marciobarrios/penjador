import type { ReactNode } from "react";

type Layer = { color: string; width: number; x?: number; y?: number };

/** Round bodies lit from above on the left: the same line several times, thinner and lighter towards the light. */
const METAL: ReadonlyArray<Layer> = [
  { color: "oklch(0.42 0.014 245)", width: 3.8 },
  { color: "oklch(0.62 0.012 242)", width: 3, x: -0.2, y: -0.2 },
  { color: "oklch(0.8 0.01 240)", width: 1.9, x: -0.5, y: -0.5 },
  { color: "oklch(0.97 0.004 240)", width: 0.8, x: -0.7, y: -0.7 },
];
const WOOD: ReadonlyArray<Layer> = [
  { color: "oklch(0.36 0.06 48)", width: 14 },
  { color: "oklch(0.47 0.08 52)", width: 13, y: -0.5 },
  { color: "oklch(0.56 0.092 56)", width: 11, y: -1.1 },
  { color: "oklch(0.64 0.098 60)", width: 8.5, y: -1.9 },
  { color: "oklch(0.71 0.096 64)", width: 5.5, y: -2.7 },
  { color: "oklch(0.78 0.086 68)", width: 2.8, y: -3.5 },
  { color: "oklch(0.9 0.05 76)", width: 0.9, y: -4.3 },
];

function Round({ d, layers }: { d: string; layers: ReadonlyArray<Layer> }) {
  return layers.map(({ color, width, x = 0, y = 0 }) => (
    <path d={d} fill="none" key={color} stroke={color} strokeWidth={width} transform={`translate(${x} ${y})`} />
  ));
}

/**
 * The wire of the hook, drawn for a tube that goes from y = 12 to y = 22, which is where `rail-tube top-3` puts it.
 * It comes down in front of the tube at the tip and goes behind it on the way to the hanger, so that part is left out.
 */
const TIP = "M10 28V20A10 10 0 0 1 26.3 12.2";
const STEM = "M30.6 22C29.4 30 20 29.5 20 39V60";

function HookWire() {
  return (
    <>
      {/* Its shadow on the tube. */}
      <path d="M12 12.5V21.5" fill="none" stroke="#000" strokeOpacity="0.22" strokeWidth="3" />
      <Round d={STEM} layers={METAL} />
      {/* The tube keeps the light from the wire right under it. */}
      <path d="M30.6 22 29.6 25" fill="none" stroke="#000" strokeOpacity="0.3" strokeWidth="3.8" />
      <Round d={TIP} layers={METAL} />
      <circle cx="10" cy="28" fill="oklch(0.62 0.012 242)" r="1.9" />
      <circle cx="9.5" cy="27.6" fill="oklch(0.9 0.006 240)" r="0.8" />
    </>
  );
}

export function Hook() {
  return (
    <svg aria-hidden="true" className="shrink-0" height="60" viewBox="0 0 40 60" width="40">
      <HookWire />
    </svg>
  );
}

/** The wood, 160 wide, with the hook's wire coming in at the top centre. For inside an svg. */
export function Shoulders() {
  const line = "M9 34C30 23 55 13 80 11 105 13 130 23 151 34";
  return (
    <g strokeLinecap="round">
      <path d={line} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth="15" transform="translate(0 4)" />
      <Round d={line} layers={WOOD} />
      {/* Grain. */}
      <path
        d="M14 34C36 23 58 15.5 80 13.5 96 14.5 112 19 126 24.5M34 27C50 20 64 16.5 78 16M96 16.5C114 19.5 132 27 147 34.5"
        fill="none"
        stroke="oklch(0.38 0.07 48)"
        strokeOpacity="0.4"
        strokeWidth="0.6"
      />
      {/* The ferrule that holds the wire. */}
      <rect fill="oklch(0.42 0.014 245)" height="6" rx="1.4" width="10" x="75" y="0" />
      <rect fill="oklch(0.7 0.012 242)" height="6" rx="1.2" width="7" x="75.6" y="0" />
      <rect fill="oklch(0.95 0.004 240)" height="6" width="1.6" x="77" y="0" />
    </g>
  );
}

/** Something on a hanger. The garment draws the shoulders itself, between its back and its front. */
export function Hung({ children }: { children: ReactNode }) {
  return (
    <span className="hung">
      <Hook />
      <span className="hung-garment">{children}</span>
    </span>
  );
}

/** An empty hanger, for pages where something is missing. */
export function Hanger({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} height="112" viewBox="0 0 200 112" width="200">
      <g transform="translate(80 0)">
        <HookWire />
      </g>
      <g transform="translate(4 56) scale(1.2)">
        <Shoulders />
      </g>
    </svg>
  );
}
