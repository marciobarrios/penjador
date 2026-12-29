"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COLOR_NAMES } from "@/lib/domain";
import { canonicalMaker, clubSearch, normalize, slugify } from "@/lib/normalize";
import type { Result } from "@/lib/result";
import { adminAction, refuse } from "@/server/admin/guard";

const id = z.number().int().positive();

const clubSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .refine((name) => normalize(name) !== ""),
  kind: z.enum(["club", "national"]),
  // ISO codes, or one of the four football nations of the UK, written as the catalogue has them.
  country: z
    .string()
    .trim()
    .regex(/^(?:[a-z]{2}|gb-(?:eng|sct|wls|nir))?$/i)
    .transform((code) => (code === "" ? null : code.length === 2 ? code.toUpperCase() : code.toLowerCase())),
  aliases: z
    .array(z.string().trim().max(100))
    .max(40)
    .transform((aliases) => [...new Set(aliases.filter((alias) => alias !== ""))]),
  colors: z.array(z.enum(COLOR_NAMES)).max(3),
});
export type ClubForm = z.input<typeof clubSchema>;

export async function createClub(input: ClubForm): Promise<Result<{ id: number }>> {
  const result = await adminAction(clubSchema, input, async (club, { db, log }) => {
    const { rows } = await db.query<{ id: number }>(
      `insert into clubs (slug, name, kind, country, aliases, colors, search)
       values (
         case when exists (select 1 from clubs where slug = $1) then $1 || '-' || substr(gen_random_uuid()::text, 1, 4)
           else $1 end,
         $2, $3, $4, $5, $6, $7)
       returning id`,
      [
        slugify(club.name),
        club.name,
        club.kind,
        club.country,
        club.aliases,
        club.colors,
        clubSearch(club.name, club.aliases),
      ],
    );
    const created = rows[0].id;
    await log("club_create", `club:${created}`, { label: club.name });
    return { id: created };
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}

export async function updateClub(clubId: number, input: ClubForm): Promise<Result<null>> {
  const schema = clubSchema.extend({ id });
  const result = await adminAction(schema, { ...input, id: clubId }, async (club, { db, log }) => {
    const { rowCount } = await db.query(
      `update clubs set name = $2, kind = $3, country = $4, aliases = $5, colors = $6, search = $7 where id = $1`,
      [club.id, club.name, club.kind, club.country, club.aliases, club.colors, clubSearch(club.name, club.aliases)],
    );
    if (rowCount !== 1) {
      refuse("not_found");
    }
    await log("club_update", `club:${club.id}`, { label: club.name });
    return null;
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}

const periodSchema = z
  .object({
    kind: z.enum(["maker", "sponsor"]),
    value: z
      .string()
      .trim()
      .max(80)
      .refine((value) => normalize(value) !== ""),
    startYear: z.number().int().min(1870).max(2100),
    endYear: z.number().int().min(1870).max(2100),
    sourceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((url) => /^https?:\/\//.test(url) && URL.canParse(url)),
  })
  .refine(({ startYear, endYear }) => endYear >= startYear);
export type PeriodForm = z.input<typeof periodSchema>;

/** The maker's usual spelling, and the key `clubsWearing` compares it by. */
function spelled(period: z.output<typeof periodSchema>) {
  const value = period.kind === "maker" ? canonicalMaker(period.value) : period.value;
  return [period.kind, value, normalize(value), period.startYear, period.endYear, period.sourceUrl];
}

const periodLabel = (club: string, value: unknown, start: number, end: number) =>
  `${club}: ${String(value)} ${start}-${end}`;

/** Adds a period to a club, or changes one of its periods when `periodId` is given. */
export async function savePeriod(clubId: number, periodId: number | null, input: PeriodForm): Promise<Result<null>> {
  const schema = z.object({ clubId: id, periodId: id.nullable(), period: periodSchema });
  const result = await adminAction(schema, { clubId, periodId, period: input }, async (data, { db, log }) => {
    const found = await db.query<{ name: string }>("select name from clubs where id = $1", [data.clubId]);
    const [club] = found.rows;
    if (club === undefined) {
      return refuse("not_found");
    }
    const values = spelled(data.period);
    const { rows } = await db.query<{ id: number }>(
      data.periodId === null
        ? `insert into club_kit_periods (club_id, kind, value, value_key, start_year, end_year, source_url)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`
        : `update club_kit_periods set kind = $2, value = $3, value_key = $4, start_year = $5, end_year = $6,
             source_url = $7
           where club_id = $1 and id = $8 returning id`,
      data.periodId === null ? [data.clubId, ...values] : [data.clubId, ...values, data.periodId],
    );
    const [saved] = rows;
    if (saved === undefined) {
      return refuse("not_found");
    }
    await log(data.periodId === null ? "period_create" : "period_update", `club:${data.clubId}`, {
      label: periodLabel(club.name, values[1], data.period.startYear, data.period.endYear),
      period: saved.id,
    });
    return null;
  });
  if (result.ok) {
    revalidatePath("/admin", "layout");
  }
  return result;
}

export async function deletePeriod(periodId: number): Promise<Result<null>> {
  const result = await adminAction(id, periodId, async (chosen, { db, log }) => {
    const { rows } = await db.query<{
      club_id: number;
      club: string;
      value: string;
      start_year: number;
      end_year: number;
    }>(
      `delete from club_kit_periods p using clubs c where p.id = $1 and c.id = p.club_id
       returning p.club_id, c.name as club, p.value, p.start_year, p.end_year`,
      [chosen],
    );
    const [gone] = rows;
    if (gone === undefined) {
      return refuse("not_found");
    }
    await log("period_delete", `club:${gone.club_id}`, {
      label: periodLabel(gone.club, gone.value, gone.start_year, gone.end_year),
      period: chosen,
    });
    return null;
  });
  if (result.ok) {
    revalidatePath("/admin", "layout");
  }
  return result;
}
