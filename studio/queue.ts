/** What was chosen in the admin to draw next, and the photos that its owners let us look at. */
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { seasonLabel } from "../src/lib/domain.ts";
import { drawingQueue } from "../src/server/admin/drawing-queue.ts";
import { getPhoto } from "../src/server/storage.ts";
import { REFERENCES } from "./files.ts";

/** Emptied every time: owners can take a photo back, and then it must not stay here. */
const LENT = path.join(REFERENCES, "lent");

export async function queue(log: (line: string) => void): Promise<void> {
  await rm(LENT, { recursive: true, force: true });
  const kits = await drawingQueue("next", 1000);
  for (const kit of kits) {
    const { slug, clubName, seasonStart, seasonEnd, kind, maker, sponsor, colors, pattern, people, lent } = kit;
    const facts = [maker, sponsor, colors.join(" and "), pattern].filter((fact) => fact !== null && fact !== "");
    log(`${slug}: ${clubName} ${seasonLabel(seasonStart, seasonEnd)} ${kind}, for ${people}. ${facts.join(", ")}`);
    for (const [index, { id, ownerId }] of lent.entries()) {
      const photo = await getPhoto(ownerId, id, "full");
      if (photo !== null) {
        await mkdir(LENT, { recursive: true });
        const file = path.join(LENT, `${slug}.${index + 1}.webp`);
        await Bun.write(file, await photo.bytes());
        log(`  ${path.relative(process.cwd(), file)}`);
      }
    }
  }
  log(`${kits.length} to draw`);
}
