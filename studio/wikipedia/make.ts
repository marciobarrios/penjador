/** Drafts of shirts from Wikipedia: one season of each club, without anyone's help. */
import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import type { ClubRecord } from "../../scripts/fetch-clubs.ts";
import type { KitPeriodRecord } from "../../scripts/fetch-kit-periods.ts";
import { readSpec, specFile, specIds } from "../files.ts";
import { specSchema } from "../spec.ts";
import { commonsFile } from "./commons.ts";
import { draft, UNTOUCHED } from "./draft.ts";
import { ARM, BODY, readDrawing } from "./drawing.ts";
import type { Reading } from "./drawing.ts";
import { logosOf } from "./logos.ts";
import { readNeck } from "./neck.ts";
import type { Grid } from "./pixels.ts";
import { fromHex, over } from "./pixels.ts";
import type { SeasonKit } from "./seasons.ts";
import { seasonKits } from "./seasons.ts";

const ROOT = path.join(import.meta.dir, "..", "..");
const YEARS = [1980, 2002] as const;
/** How many of the best known clubs are looked up. */
const CLUBS = 140;

export interface Drafted {
  id: string;
  season: SeasonKit;
  reading: Reading;
}

export async function grid(part: "body" | "left_arm", name: string, color: string): Promise<Grid> {
  const size = part === "body" ? BODY : ARM;
  const bytes = name === "" ? null : await commonsFile(`Kit_${part}${name}.png`);
  if (bytes === null) {
    return over(new Uint8Array(0), 0, size.height, fromHex(color), size.width);
  }
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return over(data, info.width, size.height, fromHex(color), size.width);
}

/** The body with the contour that Wikipedia puts on top of every drawing. */
export async function contoured(body: Grid): Promise<Grid> {
  const contour = await commonsFile("Kit_body.png");
  if (contour === null) {
    return body;
  }
  const data = await sharp(contour).ensureAlpha().raw().toBuffer();
  const at = body.at.map(
    (color, index) => over(data.subarray(index * 4, index * 4 + 4), 1, 1, color, 1).at[0] ?? color,
  );
  return { ...body, at };
}

const luck = ({ club, season }: SeasonKit): string =>
  createHash("md5")
    .update(club.name + season)
    .digest("hex");

/** One season of each club, always the same one, picked by a hash so that nobody chooses the easy ones. */
export function sample(
  kits: ReadonlyArray<SeasonKit>,
  makerOf: (kit: SeasonKit) => string | null,
  count: number,
): Array<SeasonKit> {
  const byClub = Map.groupBy(
    kits.filter((kit) => makerOf(kit) !== null),
    ({ club }) => club.wikidata_id,
  );
  return [...byClub.values()]
    .flatMap((all) => all.toSorted((a, b) => (luck(a) < luck(b) ? -1 : 1)).slice(0, 1))
    .toSorted((a, b) => b.club.fame - a.club.fame)
    .slice(0, count);
}

const until = (one: KitPeriodRecord): number => one.end_year ?? one.start_year;

/** What was seen wrong in a draft, next to Wikipedia's drawing or to a photo, and sponsors Wikipedia does not name. */
const seenSchema = z.record(
  z.string(),
  z.strictObject({
    cloth: z.string().optional(),
    neck: z.string().optional(),
    logos: z.string().optional(),
    /** Null: it had none. */
    sponsor: z.string().nullable().optional(),
  }),
);

/** A draft nobody has corrected or approved, so that writing it again loses nothing. */
async function untouched(id: string): Promise<boolean> {
  const { status, notes } = await readSpec(id);
  return status === "draft" && notes.includes(UNTOUCHED);
}

/** Keeps the drafts there are. `again` writes anew those that nobody has touched. */
export async function makeDrafts(count: number, again: boolean, log: (line: string) => void): Promise<Array<Drafted>> {
  const seed = path.join(ROOT, "db", "seed");
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- our own file
  const clubs = (await Bun.file(path.join(seed, "clubs.json")).json()) as Array<ClubRecord>;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- our own file
  const periods = (await Bun.file(path.join(seed, "kit-periods.json")).json()) as Array<KitPeriodRecord>;
  const named = ({ club, year }: SeasonKit, kind: "maker" | "sponsor"): string | null =>
    periods.find(
      (one) =>
        one.wikidata_id === club.wikidata_id && one.kind === kind && one.start_year <= year && year <= until(one),
    )?.value ?? null;
  const dressed = new Set(
    periods
      .filter((one) => one.kind === "maker" && one.start_year <= YEARS[1] && until(one) >= YEARS[0])
      .map((one) => one.wikidata_id),
  );
  const known = clubs.filter((club) => club.kind === "club" && dressed.has(club.wikidata_id)).slice(0, CLUBS);
  const kits = await seasonKits(known, YEARS, log);
  const chosen = sample(kits, (kit) => named(kit, "maker"), count);
  const seen = seenSchema.parse(await Bun.file(path.join(import.meta.dir, "looked-at.json")).json());
  const existing = new Set(await specIds());
  const drafted: Array<Drafted> = [];
  for (const season of chosen) {
    const { drawing, club, year } = season;
    const id = `${club.slug}-${year}-home`;
    if (existing.has(id) && !(again && (await untouched(id)))) {
      log(`${id}: kept as it is`);
      continue;
    }
    const body = await grid("body", drawing.body, drawing.bodyColor);
    const sleeve = await grid("left_arm", drawing.leftArm, drawing.leftArmColor);
    const maker = named(season, "maker") ?? "";
    const reading = readDrawing(body, sleeve, maker);
    const neck = readNeck(await contoured(body), reading.colors[0] ?? [255, 255, 255]);
    const { sponsor: corrected, ...remarks } = seen[id] ?? {};
    const sponsor = corrected === undefined ? named(season, "sponsor") : corrected;
    const facts = {
      id,
      team: club.name,
      season: season.season,
      year,
      maker,
      sponsor,
      sponsorChecked: corrected !== undefined,
      sources: [season.url],
    };
    const logos = await logosOf(club.slug, year, maker, sponsor);
    const spec = specSchema.parse(draft(facts, reading, neck, logos));
    spec.differences.push(...Object.values(remarks).filter((note) => note !== undefined));
    await Bun.write(specFile(id), `${JSON.stringify(spec, null, 2)}\n`);
    drafted.push({ id, season, reading });
    log(`${id}: ${neck.shape}, ${reading.layout}${reading.traced > 0 ? `, ${reading.traced} copied shapes` : ""}`);
  }
  return drafted;
}
