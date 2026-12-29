/** Files of Wikimedia Commons, kept in .cache. One every nine seconds, and still
 * it closes the door for ten minutes after some 45: then run it again, and it goes on where it was. */
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const FOLDER = path.join(import.meta.dir, "..", "..", ".cache", "commons");
const EVERY = 9000;
let last = 0;

/** The file, or null when Commons does not have it. */
export async function commonsFile(title: string): Promise<Uint8Array | null> {
  const name = title.replaceAll(" ", "_");
  const file = Bun.file(path.join(FOLDER, name.replaceAll("/", "_")));
  if (await file.exists()) {
    return file.size === 0 ? null : file.bytes();
  }
  await mkdir(FOLDER, { recursive: true });
  const hash = createHash("md5").update(name).digest("hex");
  const url = `https://upload.wikimedia.org/wikipedia/commons/${hash.slice(0, 1)}/${hash.slice(0, 2)}/${encodeURIComponent(name)}`;
  await Bun.sleep(Math.max(0, last + EVERY - Date.now()));
  last = Date.now();
  const response = await fetch(url, {
    headers: { "User-Agent": "VintageShirtCatalogue/0.1 (research script)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 404) {
    await Bun.write(file, "");
    return null;
  }
  if (!response.ok) {
    throw new Error(
      `Commons answered ${response.status} for ${name}. Wait ${response.headers.get("retry-after") ?? "?"} seconds.`,
    );
  }
  const bytes = await response.bytes();
  await Bun.write(file, bytes);
  return bytes;
}
