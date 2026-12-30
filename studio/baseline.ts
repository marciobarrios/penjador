/** Small pictures of how each shirt looked when it was last kept, to notice when a change alters another shirt. */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Sharp } from "sharp";
import { BASELINE, pictureName } from "./files.ts";
import { picture } from "./build.ts";
import { TECHNIQUES } from "./settings.ts";
import type { Technique } from "./settings.ts";

const WIDTH = 350;
/** Out of 255. Saving as WebP already moves pixels a little. */
const VISIBLE = 24;
/** Share of the picture that may differ before it counts as a change. */
const ALLOWED = 0.0005;

const reduced = (from: string | Uint8Array): Sharp =>
  sharp(from).resize({ width: WIDTH }).flatten({ background: "#e9eef0" });
const small = (id: string, technique: Technique): Sharp => reduced(picture(id, technique));

const file = (id: string, technique: Technique): string => path.join(BASELINE, pictureName(id, technique));

export async function keep(ids: ReadonlyArray<string>): Promise<void> {
  await mkdir(BASELINE, { recursive: true });
  for (const id of ids) {
    for (const technique of TECHNIQUES) {
      await small(id, technique).webp({ lossless: true }).toFile(file(id, technique));
    }
  }
}

/** How much of the picture is visibly different, from 0 to 1. */
export function changedShare(before: Uint8Array, after: Uint8Array, channels = 3): number {
  if (before.length !== after.length) {
    return 1;
  }
  let changed = 0;
  for (let index = 0; index < before.length; index += channels) {
    let most = 0;
    for (let channel = 0; channel < channels; channel++) {
      most = Math.max(most, Math.abs((before[index + channel] ?? 0) - (after[index + channel] ?? 0)));
    }
    if (most > VISIBLE) {
      changed++;
    }
  }
  return changed / (before.length / channels);
}

/** Whether nobody would notice that one picture took the place of the other. */
export async function lookTheSame(one: string | Uint8Array, other: string | Uint8Array): Promise<boolean> {
  const [before, after] = await Promise.all([one, other].map(async (from) => reduced(from).raw().toBuffer()));
  return before !== undefined && after !== undefined && changedShare(before, after) <= ALLOWED;
}

export type Comparison = { id: string; technique: Technique; result: "same" | "changed" | "new"; share: number };

export async function compare(ids: ReadonlyArray<string>): Promise<Array<Comparison>> {
  const results: Array<Comparison> = [];
  for (const id of ids) {
    for (const technique of TECHNIQUES) {
      if (!(await Bun.file(file(id, technique)).exists())) {
        results.push({ id, technique, result: "new", share: 0 });
        continue;
      }
      const [before, after] = await Promise.all([
        sharp(file(id, technique)).removeAlpha().raw().toBuffer(),
        small(id, technique).removeAlpha().raw().toBuffer(),
      ]);
      const share = changedShare(before, after);
      results.push({ id, technique, result: share > ALLOWED ? "changed" : "same", share });
    }
  }
  return results;
}
