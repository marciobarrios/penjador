/** bun run studio <command> [shirts]. See studio/README.md. */
import path from "node:path";
import { appendReview, formatReviews, mainPhoto, reviewSchema } from "./approval.ts";
import { compare, keep } from "./baseline.ts";
import { build, picture, sheet } from "./build.ts";
import { OUT, readSpec, specFile, specIds } from "./files.ts";
import { REVIEW_MODEL, referenceFiles, review } from "./review.ts";
import { queue } from "./queue.ts";
import { DEFAULT_TECHNIQUE } from "./settings.ts";
import { piecesOf } from "./spec.ts";
import { trial } from "./trial.ts";
import { approveReviewed, pull, pullPhotos, push, versionOf } from "./web.ts";
import { makeDrafts } from "./wikipedia/make.ts";

const HELP = `bun run studio <command> [shirts, all if none is named]

  build            makes both pictures of the shirts that changed (--force: of all of them)
  check            builds, and says which shirts no longer look as they did when they were kept
  keep             keeps how they look now, to compare with later
  approve          keeps them and marks them approved: only after a person has looked at both pictures
  push             takes the pictures and the photos of the real shirts to the admin of the web, to decide there
  version          the version of the pictures and of the main photo of each shirt, to write in its reviews
  record-review    appends one review of a shirt, read from stdin, and writes the file as the formatter wants it
  format-reviews   rewrites every file in studio/reviews through the repo formatter
  approve-reviewed approves on the web the shirts that two independent reviews found nothing in
  pull             writes in the specs what was decided there, and says what has to change
  queue            what was chosen in the admin to draw next, with the photos that their owners lend
  uses <piece>     which shirts have a piece of the library, such as crests/ajax-1990
  sheet            one picture with all of them, in studio/.out/sheet.webp
  differences      what is known to be wrong in each shirt; push does not take a shirt while it has any
  review           asks a model to compare each shirt with its photos in studio/.references
  draft <number>   writes drafts of shirts of the best known clubs from Wikipedia, one season of each
                   (--force: also writes again the ones nobody has corrected or approved)
  trial [models]   measures how many planted errors the reviewer finds`;

async function which(names: ReadonlyArray<string>): Promise<Array<string>> {
  const known = await specIds();
  const wrong = names.filter((name) => !known.includes(name));
  if (wrong.length > 0) {
    throw new Error(`There is no spec for ${wrong.join(", ")}`);
  }
  return names.length === 0 ? known : [...names];
}

async function make(ids: ReadonlyArray<string>, force = false): Promise<void> {
  const made = await build(ids, force);
  console.log(made.length === 0 ? "Everything is up to date" : `Made ${made.join(", ")}`);
}

/** Returns whether everything looks as it did. */
async function check(ids: ReadonlyArray<string>): Promise<boolean> {
  await make(ids);
  const results = await compare(ids);
  for (const { id, technique, result, share } of results) {
    if (result !== "same") {
      console.log(
        `${id} (${technique}): ${result}${result === "changed" ? `, ${(share * 100).toFixed(2)}% of it` : ""}`,
      );
    }
  }
  const changed = results.filter(({ result }) => result === "changed").length;
  console.log(`${results.length - changed} of ${results.length} pictures as expected`);
  return changed === 0;
}

async function approve(ids: ReadonlyArray<string>): Promise<void> {
  if (ids.length === 0) {
    throw new Error("Name the shirts to approve");
  }
  await make(ids);
  await keep(ids);
  for (const id of ids) {
    const text = await Bun.file(specFile(id)).text();
    await Bun.write(specFile(id), text.replace('"status": "draft"', '"status": "approved"'));
  }
}

async function uses(piece: string | undefined): Promise<void> {
  if (piece === undefined) {
    throw new Error("Name a piece, such as crests/ajax-1990");
  }
  for (const id of await specIds()) {
    if (piecesOf(await readSpec(id)).includes(piece)) {
      console.log(id);
    }
  }
}

async function differences(ids: ReadonlyArray<string>): Promise<void> {
  const open = (await Promise.all(ids.map(readSpec))).filter((spec) => spec.differences.length > 0);
  for (const spec of open) {
    console.log(`${spec.id} (${spec.status})\n${spec.differences.map((line) => `  - ${line}`).join("\n")}`);
  }
  console.log(`${open.length} of ${ids.length} shirts have something to correct`);
}

async function reviewAll(ids: ReadonlyArray<string>): Promise<void> {
  await make(ids);
  for (const id of ids) {
    const references = await referenceFiles(id);
    if (references.length === 0) {
      console.log(`${id}: needs a picture of the real shirt in studio/.references`);
      continue;
    }
    const answer = await review(references, picture(id, DEFAULT_TECHNIQUE));
    await Bun.write(path.join(OUT, `${id}.review.json`), JSON.stringify(answer.review, null, 2));
    const different = Object.entries(answer.review).filter(([, { verdict }]) => verdict === "different");
    console.log(`${id}: ${different.length === 0 ? "no differences" : ""}`);
    for (const [aspect, { real, drawing }] of different) {
      console.log(`  ${aspect}\n    real:    ${real}\n    drawing: ${drawing}`);
    }
  }
}

async function measure(models: ReadonlyArray<string>): Promise<void> {
  for (const { model, score } of await trial(models.length === 0 ? [REVIEW_MODEL] : models, console.log)) {
    console.log(`\n${model}, $${score.costUsd.toFixed(3)}`);
    console.log(`  errors found: ${score.found} of ${score.planted}, ${score.doubtful.length} of them doubtful`);
    console.log(`  shirts without errors left alone: ${score.clean} of ${score.untouched}`);
    for (const line of score.missed) {
      console.log(`  missed    ${line}`);
    }
    for (const line of score.doubtful) {
      console.log(`  doubtful  ${line}`);
    }
    for (const line of score.complaints) {
      console.log(`  complaint ${line}`);
    }
  }
}

const [command, ...rest] = process.argv.slice(2);
const names = rest.filter((word) => !word.startsWith("--"));
switch (command) {
  case "build": {
    await make(await which(names), rest.includes("--force"));
    break;
  }
  case "check": {
    process.exitCode = (await check(await which(names))) ? 0 : 1;
    break;
  }
  case "keep": {
    const ids = await which(names);
    await make(ids);
    await keep(ids);
    break;
  }
  case "approve": {
    await approve(names.length === 0 ? [] : await which(names));
    break;
  }
  case "push": {
    const ids = await which(names);
    await make(ids);
    await push(ids, console.log);
    break;
  }
  case "version": {
    const ids = await which(names);
    await make(ids);
    for (const id of ids) {
      const [version, photo] = await Promise.all([versionOf(id), mainPhoto(id)]);
      console.log(`${id} ${version} ${photo?.name ?? "no-photo"}`);
    }
    break;
  }
  case "record-review": {
    const [id] = names;
    if (id === undefined || names.length !== 1) {
      throw new Error("Name the shirt whose review is on stdin");
    }
    await which([id]);
    await appendReview(id, reviewSchema.parse(await Bun.stdin.json()));
    console.log(`${id}: review recorded`);
    break;
  }
  case "format-reviews": {
    console.log(`Formatted ${await formatReviews()} review files`);
    break;
  }
  case "approve-reviewed": {
    const ids = await which(names);
    if (await check(ids)) {
      await approveReviewed(ids, console.log);
    } else {
      process.exitCode = 1;
    }
    break;
  }
  case "pull": {
    const ids = await which(names);
    await make(ids);
    await pullPhotos(ids, console.log);
    const approved = await pull(ids, console.log);
    await keep(approved);
    console.log(`${approved.length} newly approved`);
    break;
  }
  case "queue": {
    await queue(console.log);
    break;
  }
  case "uses": {
    await uses(names[0]);
    break;
  }
  case "sheet": {
    const ids = await which(names);
    await make(ids);
    await sheet(ids, path.join(OUT, "sheet.webp"));
    break;
  }
  case "differences": {
    await differences(await which(names));
    break;
  }
  case "review": {
    await reviewAll(await which(names));
    break;
  }
  case "draft": {
    await makeDrafts(Number(names[0] ?? 1), rest.includes("--force"), console.log);
    break;
  }
  case "trial": {
    await measure(names);
    break;
  }
  default: {
    console.log(HELP);
  }
}
