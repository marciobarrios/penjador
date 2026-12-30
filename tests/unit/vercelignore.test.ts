import { expect, test } from "bun:test";
import path from "node:path";

const lines = async (file: string) =>
  (await Bun.file(path.join(import.meta.dir, "../..", file)).text())
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));

test("what git ignores, such as secrets and other people's photos, is not uploaded to Vercel either", async () => {
  const uploaded = new Set(await lines(".vercelignore"));
  expect((await lines(".gitignore")).filter((line) => !uploaded.has(line))).toEqual([]);
});
