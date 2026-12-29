# Shirt studio

Makes the pictures of the shirts in the catalogue. It runs on a computer, not on the server: the app only needs the
two pictures that come out for each shirt.

```
spec (what the shirt looks like) + library (crests, logos, patterns)
  → flat artwork (SVG, one for the body and one for the sleeves)
  → template of the cut (which point of the artwork each pixel shows, and how lit it is)
  → two pictures, always both: "photo" and "3d"
```

The app shows one of the two. `DEFAULT_TECHNIQUE` in `settings.ts` says which, and it is the only place to change it.

## Commands

| Command                           | What it does                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| `bun run studio build [shirts]`   | Makes both pictures of the shirts whose spec, pieces or templates changed, in `.out/`            |
| `bun run studio check [shirts]`   | Builds, and says which shirts no longer look as they did when they were kept                     |
| `bun run studio keep [shirts]`    | Keeps how they look now in `baseline/`                                                           |
| `bun run studio approve <shirts>` | Keeps them and marks them approved. Only after a person has looked at both pictures              |
| `bun run studio uses <piece>`     | Which shirts have a piece                                                                        |
| `bun run studio sheet [shirts]`   | One picture with all of them, `.out/sheet.webp`                                                  |
| `bun run studio review [shirts]`  | A model compares each shirt with its picture in `.references/<id>.jpg` and lists the differences |
| `bun run studio trial [models]`   | Measures how many planted errors (`planted.ts`) the reviewer finds                               |

The first time, `bunx playwright install chromium`: a browser draws the SVG.

## How it gets better

No model is trained. What is learnt stays in files, and nothing changes without a person agreeing to it:

- **Pieces.** Correct a crest once in `library/`, and `build` makes again every shirt that has it, and only those.
- **Baseline.** `check` then shows what else changed, so that improving one shirt does not spoil another.
- **Specs.** Each one says where its details come from (`sources`) and what is still approximate (`notes`).

## Adding a shirt

1. Look at pictures of the real one. Do not draw from memory: it goes wrong in ways that are hard to see.
2. Write `specs/<id>.json`. `spec.ts` explains every field; the closest existing shirt is a good start. The units are
   those of the artwork: the body goes from x = 210 to 776, and the hem is at y = 780.
3. Add the pieces that are missing to `library/`, as SVG with a tight `viewBox`. One-colour logos are painted by the
   spec, so any colour does. Patterns use the canvas of the artwork, `-450 0 1875 800`. Text needs the fonts Liberation,
   Nimbus and C059, or the pictures will differ from one computer to another.
4. `build`, look at both pictures, `keep`. A person approves.

## Where details may come from

- Wikipedia, Wikidata and Commons can be read by scripts.
- Football Kit Archive, Classic Football Shirts, Vintage Football Shirts and Cult Kits are looked at by a person, one
  shirt at a time, and never by a script.
- Pictures of real shirts belong to whoever took them. They go in `.references/`, which is not in git, and are never
  published.

New cuts: `templates/build/README.md`.
