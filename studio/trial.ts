/** Measures the reviewer: how many planted errors it finds, and how often it complains about shirts nobody touched. */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { inBatches } from "./build.ts";
import { OUT, readLibrary, readSpec } from "./files.ts";
import { PLANTED } from "./planted.ts";
import type { Planted } from "./planted.ts";
import { ASPECTS, QUESTION, referenceFile, review, reviewSchema } from "./review.ts";
import type { Aspect, Review } from "./review.ts";
import { DEFAULT_TECHNIQUE } from "./settings.ts";
import { specSchema } from "./spec.ts";
import { Studio } from "./studio.ts";

const FOLDER = path.join(OUT, "trial");
/** The free tier allows 5 requests a minute for each model: two at a time, each waiting 25 seconds before the next. */
const AT_ONCE = 2;
const BETWEEN = 25_000;
const ATTEMPTS = 4;
/** The provider will not look at the picture, so asking again changes nothing. */
const REFUSED = /content policy/i;

const answerSchema = z.object({
  shirt: z.string(),
  /** Null when the shirt is as it should be. */
  error: z.string().nullable(),
  review: reviewSchema,
  costUsd: z.number(),
});
export type Answer = z.infer<typeof answerSchema>;

const flagged = (one: Review): Array<Aspect> => ASPECTS.filter((aspect) => one[aspect].verdict === "different");

export interface Score {
  planted: number;
  found: number;
  missed: Array<string>;
  /** Found, but the reviewer says the same of the shirt without the error, so it may be luck. */
  doubtful: Array<string>;
  untouched: number;
  /** Untouched shirts with nothing to complain about. */
  clean: number;
  complaints: Array<string>;
  costUsd: number;
}

/** Pure, so that the arithmetic can be tested without asking any model. */
export function score(
  answers: ReadonlyArray<Answer>,
  planted: ReadonlyArray<Pick<Planted, "shirt" | "error" | "aspects">>,
): Score {
  const controls = new Map(
    answers.filter(({ error }) => error === null).map((one) => [one.shirt, flagged(one.review)]),
  );
  const result: Score = {
    planted: 0,
    found: 0,
    missed: [],
    doubtful: [],
    untouched: controls.size,
    clean: [...controls.values()].filter((aspects) => aspects.length === 0).length,
    complaints: [...controls].flatMap(([shirt, aspects]) => aspects.map((aspect) => `${shirt}: ${aspect}`)),
    costUsd: answers.reduce((sum, { costUsd }) => sum + costUsd, 0),
  };
  for (const { shirt, error, aspects } of planted) {
    const answer = answers.find((one) => one.shirt === shirt && one.error === error);
    if (answer === undefined) {
      continue;
    }
    result.planted++;
    const hits = flagged(answer.review).filter((aspect) => aspects.includes(aspect));
    if (hits.length === 0) {
      result.missed.push(`${shirt}: ${error}`);
      continue;
    }
    result.found++;
    const already = controls.get(shirt) ?? [];
    if (hits.every((aspect) => already.includes(aspect))) {
      result.doubtful.push(`${shirt}: ${error}`);
    }
  }
  return result;
}

const slug = (shirt: string, error: string | null): string =>
  `${shirt}--${(error ?? "untouched").toLowerCase().replaceAll(/[^a-z\d]+/g, "-")}`;

/** Draws every case. */
async function draw(cases: ReadonlyArray<{ shirt: string; planted: Planted | null }>): Promise<void> {
  await mkdir(FOLDER, { recursive: true });
  const studio = await Studio.open();
  try {
    await inBatches(cases, 4, async ({ shirt, planted }) => {
      const spec = await readSpec(shirt);
      const drawn = planted === null ? spec : specSchema.parse(planted.change(spec));
      const made = await studio.make(drawn, await readLibrary([drawn]));
      await sharp(made[DEFAULT_TECHNIQUE])
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 92 })
        .toFile(path.join(FOLDER, `${slug(shirt, planted?.error ?? null)}.jpg`));
    });
  } finally {
    await studio.close();
  }
}

type Case = { shirt: string; planted: Planted | null };

/** Every shirt that has a picture to compare with, first as it is and then with each of its errors. */
async function casesToAsk(): Promise<Array<Case>> {
  const cases: Array<Case> = [];
  for (const shirt of new Set(PLANTED.map((one) => one.shirt))) {
    if ((await referenceFile(shirt)) !== null) {
      const planted = PLANTED.filter((one) => one.shirt === shirt);
      cases.push({ shirt, planted: null }, ...planted.map((one) => ({ shirt, planted: one })));
    }
  }
  return cases;
}

/** Asks at the pace the limit allows. The same question about the same pictures is never paid twice. */
async function ask(model: string, one: Case, log: (line: string) => void): Promise<Answer | null> {
  const name = slug(one.shirt, one.planted?.error ?? null);
  const picture = path.join(FOLDER, `${name}.jpg`);
  const reference = await referenceFile(one.shirt);
  if (reference === null) {
    return null;
  }
  const question = new Bun.CryptoHasher("sha256")
    .update(QUESTION)
    .update(await Bun.file(picture).bytes())
    .update(await Bun.file(reference).bytes())
    .digest("hex")
    .slice(0, 12);
  const file = path.join(FOLDER, model.replaceAll(/[^a-z\d.-]+/g, "-"), `${name}--${question}.json`);
  if (await Bun.file(file).exists()) {
    return answerSchema.parse(await Bun.file(file).json());
  }
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const pause = Bun.sleep(BETWEEN * attempt);
    try {
      const answer = {
        shirt: one.shirt,
        error: one.planted?.error ?? null,
        ...(await review(reference, picture, model)),
      };
      await Bun.write(file, JSON.stringify(answer, null, 2));
      log(`${model} ${name}: ${flagged(answer.review).join(", ") || "nothing"}`);
      await pause;
      return answer;
    } catch (error) {
      log(`${model} ${name}: attempt ${attempt} failed: ${String(error).slice(0, 160)}`);
      if (REFUSED.test(String(error))) {
        return null;
      }
      await pause;
    }
  }
  return null;
}

/** Asks several models at once, since each has its own limit. */
export async function trial(
  models: ReadonlyArray<string>,
  log: (line: string) => void,
): Promise<Array<{ model: string; score: Score }>> {
  const cases = await casesToAsk();
  await draw(cases);
  return Promise.all(
    models.map(async (model) => {
      const answers: Array<Answer> = [];
      await inBatches(cases, AT_ONCE, async (one) => {
        const answer = await ask(model, one, log);
        if (answer !== null) {
          answers.push(answer);
        }
      });
      return { model, score: score(answers, PLANTED) };
    }),
  );
}
