/** Builds what changed: a shirt is made again when its spec, one of its pieces, its templates or this code change. */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { OUT, pictureName, pieceFile, readLibrary, readSpec, templateFolder, templateName } from "./files.ts";
import { TECHNIQUES } from "./settings.ts";
import type { Technique } from "./settings.ts";
import type { Spec } from "./spec.ts";
import { piecesOf } from "./spec.ts";
import { Studio } from "./studio.ts";

const CODE = ["artwork.ts", "compose.ts", "studio.ts", "template.ts"];
const PLANES = ["u", "v", "part", "shade", "alpha"];
/** How many shirts are made at once. Each needs a few hundred megabytes. */
const AT_ONCE = 4;
const BACKGROUND = "#e9eef0";

export const picture = (id: string, technique: Technique): string => path.join(OUT, pictureName(id, technique));

async function fingerprint(spec: Spec): Promise<string> {
  // Differences, notes, sources and status say nothing about how it looks.
  const { differences: _differences, notes: _notes, sources: _sources, status: _status, ...look } = spec;
  const files = [
    ...CODE.map((file) => path.join(import.meta.dir, file)),
    ...(await Promise.all(piecesOf(spec).map(pieceFile))),
    ...TECHNIQUES.flatMap((technique) =>
      [...PLANES, ...(spec.collar.buttoned === true ? ["closed"] : [])].map((plane) =>
        path.join(templateFolder(templateName(technique, spec)), `${plane}.png`),
      ),
    ),
  ];
  const hash = new Bun.CryptoHasher("sha256").update(JSON.stringify(look));
  for (const bytes of await Promise.all(files.map((file) => Bun.file(file).bytes()))) {
    hash.update(bytes);
  }
  return hash.digest("hex");
}

/** Calls `work` on every item, a few at a time. */
export async function inBatches<T>(
  items: ReadonlyArray<T>,
  size: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  const queue = [...items];
  const worker = async (): Promise<void> => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: size }, worker));
}

export async function build(ids: ReadonlyArray<string>, force = false): Promise<Array<string>> {
  await mkdir(OUT, { recursive: true });
  const stale: Array<{ spec: Spec; mark: string; print: string }> = [];
  for (const id of ids) {
    const spec = await readSpec(id);
    const mark = path.join(OUT, `${id}.sha256`);
    const print = await fingerprint(spec);
    const made = await Promise.all(TECHNIQUES.map((technique) => Bun.file(picture(id, technique)).exists()));
    const before = (await Bun.file(mark).exists()) ? await Bun.file(mark).text() : "";
    if (force || before !== print || made.includes(false)) {
      stale.push({ spec, mark, print });
    }
  }
  if (stale.length === 0) {
    return [];
  }
  const library = await readLibrary(stale.map(({ spec }) => spec));
  const studio = await Studio.open();
  try {
    await inBatches(stale, AT_ONCE, async ({ spec, mark, print }) => {
      const made = await studio.make(spec, library);
      for (const technique of TECHNIQUES) {
        await sharp(made[technique]).webp({ quality: 92, alphaQuality: 100 }).toFile(picture(spec.id, technique));
      }
      await Bun.write(mark, print);
    });
  } finally {
    await studio.close();
  }
  return stale.map(({ spec }) => spec.id);
}

/** All the shirts on one page, both ways side by side, to look at them together. */
export async function sheet(ids: ReadonlyArray<string>, file: string): Promise<void> {
  const [cell, columns] = [480, 4];
  const pictures = ids.flatMap((id) => TECHNIQUES.map((technique) => picture(id, technique)));
  const height = Math.ceil(pictures.length / columns) * cell;
  const cells = await Promise.all(
    pictures.map(async (source, index) => ({
      input: await sharp(source)
        .resize({ width: cell, height: cell, fit: "contain", background: BACKGROUND })
        .toBuffer(),
      left: (index % columns) * cell,
      top: Math.floor(index / columns) * cell,
    })),
  );
  await sharp({ create: { width: cell * columns, height, channels: 3, background: BACKGROUND } })
    .composite(cells)
    .webp({ quality: 88 })
    .toFile(file);
}
