/** Draws a spec flat, as two SVG pictures: the body and the sleeves. Pure: the pieces come in already read. */
import type { Technique } from "./settings.ts";
import type { Cut, Layer, OnNeck, Placed, Spec } from "./spec.ts";

export interface Piece {
  /** The file as a data URI. */
  uri: string;
  /** x, y, width and height of its canvas. */
  box: readonly [number, number, number, number];
}
export type Library = ReadonlyMap<string, Piece>;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export const CANVAS = { x: -450, y: 0, width: 1875, height: 800 } as const;
/** Pixels of the artwork for each unit. */
export const SCALE = 2;

type Point = readonly [number, number];
/** The top edge of the left side: neck, tip of the shoulder, end of a short sleeve and far beyond it. */
const TOP: ReadonlyArray<Point> = [
  [430, 23],
  [212, 80],
  [30, 114],
  [-420, 192],
];
/** How each of those points moves when a line goes one unit below the edge. */
const BELOW: ReadonlyArray<Point> = [
  [0.25, 0.97],
  [0.2, 0.98],
  [0.18, 0.98],
  [0.17, 0.98],
];
const SEAM = "M396 58C300 78 222 190 197 336";
const YOKE = `${SEAM}L-450 336V-10H396Z`;
const MIDDLE = 490;
/** The body is drawn from 210 to 776 but the picture turns over around 487.5. */
const MIRROR = "matrix(-1 0 0 1 975 0)";

export const cuffLine = (cut: Cut): readonly [Point, Point] =>
  cut === "long"
    ? [
        [-354, 180],
        [-342, 300],
      ]
    : [
        [30, 114],
        [66, 312],
      ];

const n = (value: number): string => String(Math.round(value * 100) / 100);
const bothSides = (svg: string): string => `${svg}<g transform="${MIRROR}">${svg}</g>`;

function rect(fill: string, x: number, y: number, width: number, height: number): string {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${fill}"/>`;
}

const everywhere = (fill: string): string => rect(fill, CANVAS.x, CANVAS.y, CANVAS.width, CANVAS.height);

function shoulderLine(color: string, at: number, width: number): string {
  const points = TOP.map(([x, y], index) => {
    const [dx, dy] = BELOW[index] ?? [0, 1];
    return `${n(x + at * dx)} ${n(y + at * dy)}`;
  });
  return `<path d="M${points.join("L")}" fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linejoin="round"/>`;
}

function image(piece: Piece, x: number, y: number, width: number, height: number, attributes = ""): string {
  return `<image href="${piece.uri}" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" preserveAspectRatio="none"${attributes}/>`;
}

class Drawing {
  private readonly definitions: Array<string> = [];

  constructor(
    private readonly library: Library,
    private readonly cut: Cut,
    private readonly picture: Technique,
  ) {}

  private define(make: (id: string) => string): string {
    const id = `d${this.definitions.length}`;
    this.definitions.push(make(id));
    return id;
  }

  private piece(name: string): Piece {
    const piece = this.library.get(name);
    if (piece === undefined) {
      throw new Error(`The library has no piece called ${name}`);
    }
    return piece;
  }

  /** A filter that paints everything in one colour, with a rim of another around it if there is an outline. */
  private paint(color: string | undefined, outline?: Placed["outline"]): string {
    if (color === undefined && outline === undefined) {
      return "";
    }
    const inside =
      color === undefined
        ? '<feOffset in="SourceGraphic" result="i"/>'
        : `<feFlood flood-color="${color}"/><feComposite in2="SourceAlpha" operator="in" result="i"/>`;
    const rim =
      outline === undefined
        ? ""
        : `<feMorphology in="SourceAlpha" operator="dilate" radius="${n(outline.width)}"/><feComposite in2="SourceAlpha" operator="over" result="o"/><feFlood flood-color="${outline.color}"/><feComposite in2="o" operator="in" result="r"/><feMerge><feMergeNode in="r"/><feMergeNode in="i"/></feMerge>`;
    const id = this.define(
      (name) =>
        `<filter id="${name}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">${inside}${rim}</filter>`,
    );
    return ` filter="url(#${id})"`;
  }

  place(one: Placed): string {
    const piece = this.piece(one.piece);
    const height = one.height ?? (one.width * piece.box[3]) / piece.box[2];
    const turned = one.rotate === undefined ? "" : ` transform="rotate(${n(one.rotate)} ${n(one.x)} ${n(one.y)})"`;
    const drawn = image(piece, one.x - one.width / 2, one.y - height / 2, one.width, height, turned);
    const filter = this.paint(one.color, one.outline);
    return filter === "" ? drawn : `<g${filter}>${drawn}</g>`;
  }

  private repeat(layer: Extract<Layer, { type: "shoulder-repeat" }>): string {
    const piece = this.piece(layer.piece);
    const height = (layer.width * piece.box[3]) / piece.box[2];
    const [neck, tip, , end] = TOP;
    if (neck === undefined || tip === undefined || end === undefined) {
      return "";
    }
    const runs = [
      { from: neck, to: tip, start: layer.starts[0] },
      { from: tip, to: end, start: layer.starts[1] },
    ];
    const drawn = runs.map(({ from, to, start }) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
      const count = Math.max(0, Math.ceil((length - layer.width / 3 - start) / layer.every));
      const row = Array.from({ length: count }, (_, index) =>
        // The run goes from the neck outwards, to the left, so its frame is upside down: the pieces are turned back.
        image(piece, -(start + index * layer.every) - layer.width / 2, layer.at - height / 2, layer.width, height),
      );
      return `<g transform="translate(${n(from[0])} ${n(from[1])}) rotate(${n(angle + 180)})">${row.join("")}</g>`;
    });
    return `<g${this.paint(layer.color)}>${bothSides(drawn.join(""))}</g>`;
  }

  private cuffLines(layer: Extract<Layer, { type: "cuff-lines" }>): string {
    const [[x1, y1], [x2, y2]] = cuffLine(this.cut);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
    const lines = layer.at.map((at) => {
      const [x, y] = [x1 + uy * at, y1 - ux * at];
      return `<path d="M${n(x - ux * 20)} ${n(y - uy * 20)}L${n(x + ux * (length + 20))} ${n(y + uy * (length + 20))}"/>`;
    });
    const dash =
      layer.dash === undefined
        ? ""
        : ` stroke-dasharray="${layer.dash.join(" ")}" stroke-dashoffset="${n(layer.dashOffset ?? 0)}"`;
    return bothSides(
      `<g stroke="${layer.color}" stroke-width="${n(layer.width)}" stroke-opacity="${layer.opacity ?? 1}"${dash}>${lines.join("")}</g>`,
    );
  }

  private pattern(layer: Extract<Layer, { type: "pattern" }>): string {
    const piece = this.piece(layer.piece);
    const drawn = image(piece, ...piece.box);
    const { moved } = layer;
    const inPlace =
      moved === undefined
        ? drawn
        : `<g transform="translate(${moved.to.join(" ")}) rotate(${moved.rotate}) translate(${-moved.from[0]} ${-moved.from[1]})">${drawn}</g>`;
    return `<g opacity="${layer.opacity ?? 1}"${this.paint(layer.color)}>${inPlace}</g>`;
  }

  private group(layer: Extract<Layer, { type: "group" }>): string {
    const { clip } = layer;
    const zone =
      clip === "yoke"
        ? `<path d="${YOKE}"/>`
        : clip === "half"
          ? rect("#000", CANVAS.x, CANVAS.y, MIDDLE - CANVAS.x, CANVAS.height)
          : rect("#000", clip.x, CANVAS.y, clip.width, CANVAS.height);
    const id = this.define((name) => `<clipPath id="${name}">${zone}</clipPath>`);
    const drawn = `<g clip-path="url(#${id})">${this.layers(layer.layers)}</g>`;
    return layer.mirrored === true ? `<g transform="${MIRROR}">${drawn}</g>` : drawn;
  }

  private layer(layer: Layer): string {
    switch (layer.type) {
      case "fill": {
        return everywhere(layer.color);
      }
      case "bars": {
        return layer.bars
          .map(([from, size]) =>
            layer.direction === "vertical"
              ? rect(layer.color, from, CANVAS.y, size, CANVAS.height)
              : rect(layer.color, CANVAS.x, from, CANVAS.width, size),
          )
          .join("");
      }
      case "pinstripes": {
        const vertical = layer.direction === "vertical";
        const span = vertical ? CANVAS.x + CANVAS.width - layer.start : 430;
        const lines = Array.from({ length: Math.ceil(span / layer.every) }, (_, index) => {
          const at = layer.start + index * layer.every;
          return vertical
            ? rect(layer.color, at, CANVAS.y, layer.width, CANVAS.height)
            : shoulderLine(layer.color, at, layer.width);
        });
        const drawn = lines.join("");
        return `<g opacity="${layer.opacity ?? 1}">${vertical ? drawn : bothSides(drawn)}</g>`;
      }
      case "shoulder-lines": {
        return bothSides(layer.at.map((at) => shoulderLine(layer.color, at, layer.width)).join(""));
      }
      case "shoulder-repeat": {
        return this.repeat(layer);
      }
      case "cuff-lines": {
        return this.cuffLines(layer);
      }
      case "raglan-seam": {
        return bothSides(`<path d="${SEAM}" fill="none" stroke="${layer.color}" stroke-width="${n(layer.width)}"/>`);
      }
      case "pattern": {
        return this.pattern(layer);
      }
      case "shape": {
        return `<path d="${layer.path}" fill="${layer.color}"/>`;
      }
      case "line": {
        return `<path d="${layer.path}" fill="none" stroke="${layer.color}" stroke-width="${n(layer.width)}" stroke-linejoin="round"/>`;
      }
      case "group": {
        return this.group(layer);
      }
      case "only": {
        return layer.picture === this.picture ? this.layers(layer.layers) : "";
      }
    }
  }

  layers(layers: ReadonlyArray<Layer>): string {
    return layers.map((one) => this.layer(one)).join("");
  }

  finish(content: string, box: Box = CANVAS, scale: number = SCALE): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" width="${box.width * scale}" height="${box.height * scale}"><defs>${this.definitions.join("")}</defs>${content}</svg>`;
  }
}

export interface Artwork {
  body: string;
  sleeves: string;
}

export function drawArtwork(spec: Spec, library: Library, picture: Technique): Artwork {
  const side = (layers: ReadonlyArray<Layer>, pieces: ReadonlyArray<Placed>): string => {
    const drawing = new Drawing(library, spec.cut, picture);
    const content = drawing.layers(layers) + pieces.map((one) => drawing.place(one)).join("");
    return drawing.finish(content);
  };
  return { body: side(spec.body, spec.pieces), sleeves: side(spec.sleeves, spec.sleevePieces ?? []) };
}

/** What a neck has on it, as an SVG over the finished picture, `width` pixels wide. */
export function drawOnNeck(
  one: OnNeck,
  cut: Cut,
  library: Library,
  { width, height, picture }: { width: number; height: number; picture: Technique },
): string {
  const drawing = new Drawing(library, cut, picture);
  const pieces = (one.pieces ?? []).map((piece) => drawing.place(piece)).join("");
  const scale = width / 1000;
  return drawing.finish(
    drawing.layers(one.layers ?? []) + pieces,
    { x: 0, y: 0, width: 1000, height: height / scale },
    scale,
  );
}
