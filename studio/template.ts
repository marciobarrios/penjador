/** A template says, for each pixel of the final picture, which point of the flat artwork it shows and how lit it is. */
import path from "node:path";
import sharp from "sharp";
import { templateFolder } from "./files.ts";

/** What each pixel is, as templates/build/pack.py writes it. */
export const PART = {
  none: 0,
  body: 1,
  sleeve: 2,
  collar: 3,
  cuff: 4,
  inside: 5,
  laces: 6,
  placket: 7,
  eyelets: 8,
} as const;

export interface Template {
  width: number;
  height: number;
  u: Uint16Array;
  v: Uint16Array;
  part: Uint8Array;
  shade: Uint8Array;
  /** How lit it is with the neck buttoned up, for the cuts that can be. */
  closed?: Uint8Array;
  alpha: Uint8Array;
}

/** The scales pack.py uses. */
export const artworkX = (u: number): number => u / 16 - 460;
export const artworkY = (v: number): number => v / 16 - 300;
export const collarShare = (v: number): number => v / 20_000;
export const light = (shade: number): number => shade / 220;

async function plane(folder: string, name: string): Promise<{ data: Buffer; width: number; height: number }> {
  const deep = name === "u" || name === "v";
  const { data, info } = await sharp(path.join(folder, `${name}.png`))
    // Without this, sharp reduces pictures of 16 bits to 8.
    .toColourspace(deep ? "grey16" : "b-w")
    .raw({ depth: deep ? "ushort" : "uchar" })
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) {
    throw new Error(`${folder}/${name}.png should be grey`);
  }
  return { data, width: info.width, height: info.height };
}

const words = (bytes: Buffer): Uint16Array =>
  new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

export async function readTemplate(name: string): Promise<Template> {
  const folder = templateFolder(name);
  const canClose = await Bun.file(path.join(folder, "closed.png")).exists();
  const [u, v, part, shade, alpha] = await Promise.all([
    plane(folder, "u"),
    plane(folder, "v"),
    plane(folder, "part"),
    plane(folder, "shade"),
    plane(folder, "alpha"),
  ]);
  return {
    width: u.width,
    height: u.height,
    u: words(u.data),
    v: words(v.data),
    part: part.data,
    shade: shade.data,
    alpha: alpha.data,
    ...(canClose ? { closed: (await plane(folder, "closed")).data } : null),
  };
}
