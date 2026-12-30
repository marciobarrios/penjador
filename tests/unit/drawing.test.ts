import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { isDrawingFile, photoFile, pictureFile } from "../../src/lib/drawing";
import { readReferences } from "../../studio/references";

const HASH = "0123456789abcdef";

test("the bucket only serves paths the studio could have made", () => {
  const photo = { name: HASH, extension: "jpg" } as const;
  for (const isSmall of [true, false]) {
    expect(isDrawingFile(pictureFile("ajax-1995-home", HASH, "3d", isSmall))).toBe(true);
    expect(isDrawingFile(photoFile("ajax-1995-home", photo, isSmall))).toBe(true);
  }
  for (const wrong of [
    "",
    "ajax-1995-home",
    `../photos/${HASH}/photo.webp`,
    `ajax-1995-home/../${HASH}/photo.webp`,
    `ajax-1995-home/${HASH}/photo.svg`,
    `ajax-1995-home/${HASH}/other.webp`,
    `ajax-1995-home/real/${HASH}.html`,
    `ajax-1995-home/real/${HASH}.jpg/more`,
  ]) {
    expect(isDrawingFile(wrong), wrong).toBe(false);
  }
});

test("every shirt says which photos of the real one it was made from", async () => {
  const specs = await readdir(path.join(import.meta.dir, "../../studio/specs"));
  const references = await readReferences();
  expect(Object.keys(references).toSorted()).toEqual(specs.map((file) => file.replace(/\.json$/, "")).toSorted());
  const files = Object.values(references).flatMap((photos) => photos.map(({ file }) => file));
  expect(new Set(files).size).toBe(files.length);
  for (const [id, photos] of Object.entries(references)) {
    expect(photos.length, id).toBeGreaterThan(0);
    expect(
      photos.every(({ file }) => file.startsWith(`${id}.`)),
      id,
    ).toBe(true);
  }
});
