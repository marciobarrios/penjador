/** Takes the pictures and the photos of the real shirts to the admin of the web, and brings back what was decided. */
import pg from "pg";
import sharp from "sharp";
import { clubKey, normalize } from "../src/lib/normalize.ts";
import { photoFile, pictureFile, yearsOf } from "../src/lib/drawing.ts";
import type { DrawingPhoto, DrawingStatus } from "../src/lib/drawing.ts";
import { deleteFile, getFile, putFile } from "../src/server/bucket.ts";
import { obstaclesOf } from "./approval.ts";
import { lookTheSame } from "./baseline.ts";
import { inBatches, picture } from "./build.ts";
import { hashOf, readSpec, specFile } from "./files.ts";
import { readReferences, referencePath } from "./references.ts";
import { TECHNIQUES } from "./settings.ts";

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
/** Width of the ones for lists. */
const SMALL = 500;
const AT_ONCE = 6;
const at = (file: string): string => `drawings/${file}`;

type Row = { id: string; version: string; status: DrawingStatus; comment: string; photos: Array<DrawingPhoto> };

async function withDatabase<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (url === undefined) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = new pg.Client({ connectionString: url.replace("sslmode=require", "sslmode=verify-full") });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

const small = async (bytes: Uint8Array): Promise<Uint8Array> =>
  // `rotate` without an angle turns a photo the way its camera says.
  sharp(bytes)
    .rotate()
    .resize({ width: SMALL, height: SMALL, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

/** A name made of the bytes: the same pictures always have the same version, however they were made. */
export async function versionOf(id: string): Promise<string> {
  return hashOf(...(await Promise.all(TECHNIQUES.map((technique) => Bun.file(picture(id, technique)).bytes()))));
}

/** Whether what is on the web looks like what is here, although its bytes may be others. */
async function sameAsWeb(id: string, version: string): Promise<boolean> {
  const same = await Promise.all(
    TECHNIQUES.map(async (technique) => {
      const file = await getFile(at(pictureFile(id, version, technique)));
      return file !== null && (await lookTheSame(await file.bytes(), picture(id, technique)));
    }),
  );
  return same.every(Boolean);
}

const asPhoto = (file: string, name: string, page?: string | null, label?: string | null): DrawingPhoto => ({
  name,
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the schema of the list allows no other
  extension: file.slice(file.lastIndexOf(".") + 1) as DrawingPhoto["extension"],
  ...(typeof page === "string" ? { page } : null),
  ...(typeof label === "string" ? { label } : null),
});

/**
 * Uploads what is new. A shirt that looks different waits for a decision again; notes and photos can change without
 * that, and so can what nobody would see. A shirt that was approved before there was an admin for this arrives approved. New pictures with something
 * known to be wrong stay here: nobody should spend their time finding what we already know.
 */
export async function push(ids: ReadonlyArray<string>, log: (line: string) => void): Promise<void> {
  const references = await readReferences();
  await withDatabase(async (client) => {
    const { rows } = await client.query<Row>("select id, version, status, comment, photos from drawings");
    const before = new Map(rows.map((row) => [row.id, row]));
    await inBatches(ids, AT_ONCE, async (id) => {
      const spec = await readSpec(id);
      const old = before.get(id);
      const version = await versionOf(id);
      const decided = old !== undefined && (old.version === version || (await sameAsWeb(id, old.version)));
      if (!decided && spec.differences.length > 0) {
        log(`${id}: not taken, there is still something to correct: ${spec.differences.join(" ")}`);
        return;
      }
      if (old?.version !== version) {
        for (const technique of TECHNIQUES) {
          const bytes = await Bun.file(picture(id, technique)).bytes();
          await putFile(at(pictureFile(id, version, technique)), bytes, TYPES.webp);
          await putFile(at(pictureFile(id, version, technique, true)), await small(bytes), TYPES.webp);
        }
      }
      const photos: Array<DrawingPhoto> = [];
      for (const { file, page, label } of references[id] ?? []) {
        const bytes = await Bun.file(referencePath(file)).bytes();
        const photo = asPhoto(file, hashOf(bytes), page, label);
        photos.push(photo);
        if (old?.photos.some(({ name }) => name === photo.name) !== true) {
          await putFile(at(photoFile(id, photo)), bytes, TYPES[photo.extension]);
          await putFile(at(photoFile(id, photo, true)), await small(bytes), TYPES.webp);
        }
      }
      // The first note says how the spec was written, which is no difference with the real shirt.
      const notes = [...spec.differences, ...spec.notes].filter(
        (note) => !note.startsWith("Written from Wikipedia's kit drawing"),
      );
      // Only by its exact name or alias: a wrong club would show this shirt as its own.
      const clubs = await client.query<{ id: number }>(
        `select id from clubs where ' | ' || search || ' | ' like any(array['% | ' || $1 || ' | %', '% | ' || $2 || ' | %'])
         order by (' | ' || search || ' | ' like '% | ' || $1 || ' | %') desc, fame desc limit 1`,
        [normalize(spec.team), clubKey(spec.team)],
      );
      const [club] = clubs.rows;
      const { maker, sponsor, colors, pattern } = spec.catalogue;
      const { first, last } = yearsOf(spec.season);
      if (club === undefined) {
        log(`${id}: the catalogue has no ${spec.team}, so its shirts will not show this picture`);
      }
      await client.query(
        `insert into drawings (id, team, season, kind, version, photos, notes, sources, status, decided_at, club_id,
           first_year, last_year, maker, sponsor, colors, pattern)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, case when $9 = 'approved' then now() end, $11, $12, $13,
           $14, $15, $16, $17)
         on conflict (id) do update set team = $2, season = $3, kind = $4, version = $5, photos = $6, notes = $7,
           sources = $8, club_id = $11, first_year = $12, last_year = $13, maker = $14, sponsor = $15,
           colors = $16, pattern = $17, updated_at = now(),
           automatic_version = case when $10 and drawings.automatic_version = drawings.version then $5
             else drawings.automatic_version end,
           is_automatic = $10 and drawings.is_automatic,
           status = case when $10 then drawings.status else 'pending' end,
           decided_by = case when $10 then drawings.decided_by end,
           decided_at = case when $10 then drawings.decided_at end`,
        [
          id,
          spec.team,
          spec.season,
          spec.kind,
          version,
          JSON.stringify(photos),
          notes,
          spec.sources,
          spec.status === "approved" ? "approved" : "pending",
          decided,
          club?.id ?? null,
          first,
          last,
          maker,
          sponsor,
          colors,
          pattern,
        ],
      );
      // Only now that nothing points to them.
      if (old !== undefined && old.version !== version) {
        for (const technique of TECHNIQUES) {
          await deleteFile(at(pictureFile(id, old.version, technique)));
          await deleteFile(at(pictureFile(id, old.version, technique, true)));
        }
      }
      log(`${id}: ${old === undefined ? "new" : old.version === version ? "same pictures" : "new version"}`);
    });
  });
}

/**
 * Approves on the web, without a person, the shirts that wait there and that two independent reviews found nothing in.
 * One that a person took back stays for them while its pictures are the same.
 */
export async function approveReviewed(ids: ReadonlyArray<string>, log: (line: string) => void): Promise<void> {
  await withDatabase(async (client) => {
    const { rows } = await client.query<{
      id: string;
      version: string;
      comment: string;
      photo: string | null;
      is_taken_back: boolean;
    }>(
      `select id, version, comment, photos->0->>'name' as photo, automatic_version is not distinct from version as is_taken_back
       from drawings where id = any($1) and status = 'pending' order by id`,
      [ids],
    );
    let approved = 0;
    for (const { id, version, comment, photo, is_taken_back: isTakenBack } of rows) {
      const reasons = [
        ...(isTakenBack ? ["a person took back the approval of these pictures"] : []),
        ...(version === (await versionOf(id)) ? [] : ["the web has other pictures: push first"]),
        ...(await obstaclesOf(id, version, photo, comment)),
      ];
      if (reasons.length > 0) {
        log(`${id}: left for a person: ${reasons.join("; ")}`);
        continue;
      }
      // Somebody may have decided meanwhile.
      const { rowCount } = await client.query(
        `update drawings set status = 'approved', is_automatic = true, automatic_version = version, decided_by = null, decided_at = now()
         where id = $1 and version = $2 and status = 'pending' and comment = $3 and photos->0->>'name' = $4
           and automatic_version is distinct from version`,
        [id, version, comment, photo],
      );
      approved += rowCount ?? 0;
      log(`${id}: ${rowCount === 1 ? "approved" : "decided by somebody meanwhile"}`);
    }
    log(`${approved} of ${rows.length} approved`);
  });
}

/** Writes the decisions in the specs, and returns the shirts approved now, whose baseline has to be kept. */
export async function pull(ids: ReadonlyArray<string>, log: (line: string) => void): Promise<Array<string>> {
  const { rows } = await withDatabase((client) =>
    client.query<Row>("select id, version, status, comment, photos from drawings where id = any($1) order by id", [
      ids,
    ]),
  );
  const approved: Array<string> = [];
  for (const { id, version, status, comment } of rows) {
    if (version !== (await versionOf(id)) && !(await sameAsWeb(id, version))) {
      log(`${id}: the web has another version, so its decision is left there. Push first`);
      continue;
    }
    const text = await Bun.file(specFile(id)).text();
    const decided = status === "approved" ? "approved" : "draft";
    const written = text.replace(/"status": "(?:draft|approved)"/, `"status": "${decided}"`);
    if (written !== text) {
      await Bun.write(specFile(id), written);
      log(`${id}: ${decided}`);
      if (decided === "approved") {
        approved.push(id);
      }
    }
    if (status === "changes") {
      log(`${id}: change this: ${comment}`);
    }
  }
  return approved;
}

/** Brings back the photos of the real shirts that this computer does not have. */
export async function pullPhotos(ids: ReadonlyArray<string>, log: (line: string) => void): Promise<void> {
  const references = await readReferences();
  const { rows } = await withDatabase((client) =>
    client.query<Row>("select id, photos from drawings where id = any($1)", [ids]),
  );
  for (const { id, photos } of rows) {
    // Both lists are in the same order.
    for (const [index, { file }] of (references[id] ?? []).entries()) {
      const photo = photos[index];
      if (photo === undefined || (await Bun.file(referencePath(file)).exists())) {
        continue;
      }
      const stored = await getFile(at(photoFile(id, photo)));
      if (stored !== null) {
        await Bun.write(referencePath(file), await stored.bytes());
        log(`${file}: brought back`);
      }
    }
  }
}
