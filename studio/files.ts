/** Where things are, and reading specs and pieces. */
import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Library, Piece } from "./artwork.ts";
import { CANVAS } from "./artwork.ts";
import type { Technique } from "./settings.ts";
import type { Spec } from "./spec.ts";
import { piecesOf, specSchema } from "./spec.ts";

const at = (...parts: Array<string>): string => path.join(import.meta.dir, ...parts);
export const SPECS = at("specs");
export const LIBRARY = at("library");
/** Small pictures of how each shirt should look, to notice when a change alters one. */
export const BASELINE = at("baseline");
/** Made here and not in git. */
export const OUT = at(".out");
/** Pictures of the real shirts, from other people. Not in git, and never published. */
export const REFERENCES = at(".references");

/** A short name made of some bytes. */
export function hashOf(...parts: ReadonlyArray<Uint8Array>): string {
  const hash = new Bun.CryptoHasher("sha256");
  for (const part of parts) {
    hash.update(part);
  }
  return hash.digest("hex").slice(0, 16);
}

/** The name of the template a shirt uses. The photos already have loose sleeves, and long ones end in a cuff. */
export const templateName = (technique: Technique, { cut, looseSleeves }: Pick<Spec, "cut" | "looseSleeves">): string =>
  `${technique}-${cut}${looseSleeves === true && technique === "3d" && cut !== "long" ? "-loose" : ""}`;
export const templateFolder = (name: string): string => at("templates", "data", name);
export const pictureName = (id: string, technique: Technique): string => `${id}.${technique}.webp`;

export async function specIds(): Promise<Array<string>> {
  const files = await readdir(SPECS);
  return files
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .toSorted();
}

export const specFile = (id: string): string => path.join(SPECS, `${id}.json`);

export async function readSpec(id: string): Promise<Spec> {
  const parsed = specSchema.safeParse(await Bun.file(specFile(id)).json());
  if (!parsed.success) {
    throw new Error(`${id}.json is not valid:\n${parsed.error.message}`);
  }
  if (parsed.data.id !== id) {
    throw new Error(`${id}.json says its id is ${parsed.data.id}`);
  }
  return parsed.data;
}

/** The file of a piece: a drawing, or a picture when drawing it is not possible. */
export async function pieceFile(name: string): Promise<string> {
  for (const extension of ["svg", "webp"]) {
    const file = path.join(LIBRARY, `${name}.${extension}`);
    if (await Bun.file(file).exists()) {
      return file;
    }
  }
  throw new Error(`The library has no piece called ${name}`);
}

function boxOf(svg: string, name: string): Piece["box"] {
  const numbers =
    /<svg[^>]*\sviewBox="([^"]+)"/
      .exec(svg)?.[1]
      ?.trim()
      .split(/[\s,]+/)
      .map(Number) ?? [];
  const [x, y, width, height] = numbers;
  if (x === undefined || y === undefined || width === undefined || height === undefined) {
    throw new Error(`${name} needs a viewBox with four numbers`);
  }
  return [x, y, width, height];
}

export async function readPiece(name: string): Promise<Piece> {
  const file = await pieceFile(name);
  const bytes = await Bun.file(file).bytes();
  if (file.endsWith(".svg")) {
    const box = boxOf(new TextDecoder().decode(bytes), name);
    return { uri: `data:image/svg+xml;base64,${bytes.toBase64()}`, box };
  }
  const { width, height } = await sharp(bytes).metadata();
  // A pattern saved as a picture covers the whole canvas.
  const box: Piece["box"] = name.startsWith("patterns/")
    ? [CANVAS.x, CANVAS.y, CANVAS.width, CANVAS.height]
    : [0, 0, width, height];
  return { uri: `data:image/webp;base64,${bytes.toBase64()}`, box };
}

export async function readLibrary(specs: ReadonlyArray<Spec>): Promise<Library> {
  const names = [...new Set(specs.flatMap(piecesOf))];
  return new Map(await Promise.all(names.map(async (name) => [name, await readPiece(name)] as const)));
}

/** Every piece there is, such as crests/ajax-1990. */
export async function pieceNames(): Promise<Set<string>> {
  const files = await readdir(LIBRARY, { recursive: true });
  return new Set(files.map((file) => file.replace(/\.(?:svg|webp)$/, "")));
}
