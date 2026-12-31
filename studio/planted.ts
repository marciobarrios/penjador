/** Errors put into the shirts on purpose, to measure how many the reviewer finds before trusting it with anything. */
import type { Aspect } from "./review.ts";
import type { Layer, Spec } from "./spec.ts";

export interface Planted {
  shirt: string;
  error: string;
  /** Pointing out any of these counts as finding it. */
  aspects: ReadonlyArray<Aspect>;
  change: (spec: Spec) => Spec;
}

const MIDDLE = 975;
const onBoth = (spec: Spec, change: (layers: Array<Layer>) => Array<Layer>): Spec => ({
  ...spec,
  body: change(spec.body),
  sleeves: change(spec.sleeves),
});
const without =
  (...types: Array<Layer["type"]>) =>
  (layers: Array<Layer>): Array<Layer> =>
    layers
      .filter((layer) => !types.includes(layer.type))
      .map((layer) =>
        layer.type === "group" || layer.type === "only" ? { ...layer, layers: without(...types)(layer.layers) } : layer,
      )
      .filter((layer) => !("layers" in layer) || layer.layers.length > 0);
const recolored =
  (from: string, to: string) =>
  (layers: Array<Layer>): Array<Layer> =>
    layers.map((layer) => {
      if (layer.type === "group" || layer.type === "only") {
        return { ...layer, layers: recolored(from, to)(layer.layers) };
      }
      return layer.color === from ? { ...layer, color: to } : layer;
    });
const swapped =
  (one: string, other: string) =>
  (layers: Array<Layer>): Array<Layer> =>
    recolored("#000000", other)(recolored(other, one)(recolored(one, "#000000")(layers)));
const noPiece = (spec: Spec, kind: string): Spec => ({
  ...spec,
  pieces: spec.pieces.filter(({ piece }) => !piece.startsWith(kind)),
});
const otherPiece = (spec: Spec, kind: string, piece: string, width?: number): Spec => ({
  ...spec,
  pieces: spec.pieces.map((one) => (one.piece.startsWith(kind) ? { ...one, piece, width: width ?? one.width } : one)),
});

export const PLANTED: ReadonlyArray<Planted> = [
  { shirt: "ajax-1994-home", error: "no sponsor", aspects: ["sponsor"], change: (spec) => noPiece(spec, "sponsors/") },
  {
    shirt: "ajax-1994-home",
    error: "white cuffs instead of red",
    aspects: ["sleeves"],
    change: (spec) => ({ ...spec, cuffs: "#fbfbfa" }),
  },
  {
    shirt: "ajax-1994-home",
    error: "adidas instead of Umbro",
    aspects: ["maker"],
    change: (spec) => otherPiece(spec, "makers/", "makers/adidas-trefoil-word", 56),
  },
  {
    shirt: "arsenal-1991-away",
    error: "Sharp instead of JVC",
    aspects: ["sponsor"],
    change: (spec) => otherPiece(spec, "sponsors/", "sponsors/sharp"),
  },
  {
    shirt: "arsenal-1991-away",
    error: "plain yellow collar",
    aspects: ["collarColors"],
    change: (spec) => ({ ...spec, collar: { color: spec.collar.color } }),
  },
  {
    shirt: "arsenal-1991-away",
    error: "orange instead of yellow",
    aspects: ["clothColors"],
    change: (spec) => onBoth(spec, recolored("#f7c716", "#f08a14")),
  },
  {
    shirt: "barcelona-1992-home",
    error: "round neck instead of a polo collar",
    aspects: ["collarShape"],
    change: (spec) => ({ ...spec, cut: "crew" }),
  },
  {
    shirt: "barcelona-1992-home",
    error: "stripes in the opposite order",
    aspects: ["pattern", "clothColors"],
    change: (spec) => ({
      ...spec,
      body: spec.body.map((layer, index) =>
        index === 0 && layer.type === "fill"
          ? { ...layer, color: "#1d3a9b" }
          : layer.type === "bars"
            ? { ...layer, color: "#c2142f" }
            : layer,
      ),
    }),
  },
  {
    shirt: "barcelona-1992-home",
    error: "no tape on the shoulders",
    aspects: ["shoulders"],
    change: (spec) => onBoth(spec, without("shoulder-lines", "shoulder-repeat")),
  },
  {
    shirt: "brazil-1970-home",
    error: "blue collar and cuffs instead of green",
    aspects: ["collarColors", "sleeves"],
    change: (spec) => ({ ...spec, collar: { color: "#1d3a9b" }, cuffs: "#1d3a9b" }),
  },
  { shirt: "brazil-1970-home", error: "no crest", aspects: ["crest"], change: (spec) => noPiece(spec, "crests/") },
  {
    shirt: "brazil-1970-home",
    error: "V neck instead of round",
    aspects: ["collarShape"],
    change: (spec) => ({ ...spec, cut: "v" }),
  },
  {
    shirt: "denmark-1986-home",
    error: "halves on the wrong sides",
    aspects: ["pattern", "clothColors"],
    change: (spec) => ({
      ...spec,
      body: spec.body.map((layer) =>
        layer.type === "group" && layer.clip === "half" ? { ...layer, mirrored: true } : layer,
      ),
    }),
  },
  {
    shirt: "denmark-1986-home",
    error: "no chevrons on the shoulders",
    aspects: ["shoulders"],
    change: (spec) => onBoth(spec, without("shoulder-lines", "shoulder-repeat")),
  },
  {
    shirt: "denmark-1986-home",
    error: "Umbro instead of Hummel",
    aspects: ["maker"],
    change: (spec) => otherPiece(spec, "makers/", "makers/umbro"),
  },
  {
    shirt: "france-1984-home",
    error: "two white hoops instead of three",
    aspects: ["pattern"],
    change: (spec) => ({
      ...spec,
      body: spec.body.map((layer) =>
        layer.type === "bars" && layer.bars.length === 3 ? { ...layer, bars: layer.bars.slice(0, 2) } : layer,
      ),
    }),
  },
  {
    shirt: "france-1984-home",
    error: "crest and maker on the wrong sides",
    aspects: ["crest", "maker"],
    change: (spec) => ({ ...spec, pieces: spec.pieces.map((one) => ({ ...one, x: MIDDLE - one.x })) }),
  },
  {
    shirt: "france-1984-home",
    error: "no stripes on the shoulders",
    aspects: ["shoulders"],
    change: (spec) => onBoth(spec, without("shoulder-lines")),
  },
  {
    shirt: "manchester-united-1992-home",
    error: "polo collar without laces",
    aspects: ["collarShape"],
    // The laces are drawn on the neck.
    change: ({ neck: _, ...spec }) => spec,
  },
  {
    shirt: "manchester-united-1992-home",
    error: "JVC instead of Sharp",
    aspects: ["sponsor"],
    change: (spec) => otherPiece(spec, "sponsors/", "sponsors/jvc", 240),
  },
  {
    shirt: "manchester-united-1992-home",
    error: "red collar instead of white",
    aspects: ["collarColors"],
    change: (spec) => ({ ...spec, collar: { ...spec.collar, color: "#c90f24", trims: [] } }),
  },
  {
    shirt: "netherlands-1988-home",
    error: "plain orange, without its print",
    aspects: ["pattern"],
    change: (spec) => onBoth(spec, (layers) => [{ type: "fill", color: "#f06810" }, ...without("pattern")(layers)]),
  },
  {
    shirt: "netherlands-1988-home",
    error: "German crest instead of the lion",
    aspects: ["crest"],
    change: (spec) => otherPiece(spec, "crests/", "crests/germany-dfb-1990"),
  },
  {
    shirt: "netherlands-1988-home",
    error: "black collar instead of white",
    aspects: ["collarColors"],
    change: (spec) => ({ ...spec, collar: { color: "#161616" } }),
  },
  {
    shirt: "newcastle-united-1995-home",
    error: "twice as many stripes, half as wide",
    aspects: ["pattern"],
    change: (spec) => ({
      ...spec,
      body: spec.body.map((layer) =>
        layer.type === "pattern"
          ? {
              type: "bars",
              direction: "vertical",
              color: "#17171a",
              bars: Array.from({ length: 8 }, (_, index): [number, number] => [119 + index * 106, 53]),
            }
          : layer,
      ),
    }),
  },
  {
    shirt: "newcastle-united-1995-home",
    error: "Sharp instead of Brown Ale",
    aspects: ["sponsor"],
    change: (spec) => otherPiece(spec, "sponsors/", "sponsors/sharp", 300),
  },
  {
    shirt: "newcastle-united-1995-home",
    error: "red stripes on the sleeves instead of navy",
    aspects: ["shoulders"],
    change: (spec) => onBoth(spec, recolored("#15162a", "#d9101f")),
  },
  {
    shirt: "peru-1978-home",
    error: "sash the other way",
    aspects: ["pattern", "clothColors"],
    change: (spec) => ({
      ...spec,
      body: spec.body.map((layer) =>
        layer.type === "shape" ? { ...layer, path: "M363 0H211V92L770 684V455Z" } : layer,
      ),
    }),
  },
  {
    shirt: "peru-1978-home",
    error: "short sleeves instead of long",
    aspects: ["sleeves"],
    change: (spec) => ({ ...spec, cut: "polo" }),
  },
  {
    shirt: "peru-1978-home",
    error: "crest of Brazil",
    aspects: ["crest"],
    change: (spec) => otherPiece(spec, "crests/", "crests/brazil-cbd"),
  },
  {
    shirt: "sampdoria-1990-home",
    error: "black band above the red one",
    aspects: ["pattern"],
    change: (spec) => ({ ...spec, body: swapped("#cf2032", "#17171a")(spec.body) }),
  },
  {
    shirt: "sampdoria-1990-home",
    error: "adidas instead of Asics",
    aspects: ["maker"],
    change: (spec) => otherPiece(spec, "makers/", "makers/adidas-trefoil-word", 60),
  },
  {
    shirt: "sampdoria-1990-home",
    error: "sky blue instead of royal blue",
    aspects: ["clothColors"],
    change: (spec) => {
      const sky = "#6fb7e9";
      const cloth = onBoth(spec, recolored("#2058cc", sky));
      return { ...cloth, collar: { color: sky }, cuffs: sky };
    },
  },
];
