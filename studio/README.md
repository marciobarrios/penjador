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
| `bun run studio push [shirts]`    | Takes the pictures and the photos of the real shirts to the admin of the web, to decide there    |
| `bun run studio pull [shirts]`    | Writes in the specs what was decided there, and says what has to change                          |
| `bun run studio uses <piece>`     | Which shirts have a piece                                                                        |
| `bun run studio sheet [shirts]`   | One picture with all of them, `.out/sheet.webp`                                                  |
| `bun run studio review [shirts]`  | A model compares each shirt with its picture in `.references/<id>.jpg` and lists the differences |
| `bun run studio draft <number>`   | Writes drafts from Wikipedia: one season of each of the best known clubs. See below              |
| `bun run studio trial [models]`   | Measures how many planted errors (`planted.ts`) the reviewer finds                               |

The first time, `bunx playwright install chromium`: a browser draws the SVG.

## Photos of the real shirts, and who approves

Each shirt was made looking at photos of the real one. They belong to other people, so they are never in git nor public:
they are in `.references/`, which git ignores, and in the private bucket. `references.json` says which ones each shirt
has and the page they come from. `pull` brings back those missing on this computer.

A superadmin compares and decides in `/admin/drawings`:

1. `push` uploads what is new. A shirt whose pictures changed waits for a decision again.
2. There, each shirt is approved or gets a comment with what has to change.
3. `pull` marks the approved ones in their specs, keeps their baseline and prints the comments. Commit that.

`bun run studio` talks to the dev database, and `bun run studio:production` to the real one, which is where people
decide. A decision is about the exact pictures that were seen: if they changed since, `pull` leaves it out.

## How it gets better

No model is trained. What is learnt stays in files, and nothing changes without a person agreeing to it:

- **Pieces.** Correct a crest once in `library/`, and `build` makes again every shirt that has it, and only those.
- **Baseline.** `check` then shows what else changed, so that improving one shirt does not spoil another.
- **Specs.** Each one says where its details come from (`sources`) and what is still approximate (`notes`).

## How far to trust the reviewer

It helps, but it does not replace looking. Measured in December 2026 with 33 planted errors in 11 shirts, one try each:

| Model                     | Errors found                                  | Untouched shirts left alone | Cost for all |
| ------------------------- | --------------------------------------------- | --------------------------- | ------------ |
| `google/gemini-2.5-flash` | 26 of 33, one of them doubtful                | 7 of 11                     | $0.14        |
| `openai/gpt-5-mini`       | 22 of 30, four doubtful; it refused one photo | 4 of 10                     | $0.17        |

- It finds wrong or missing logos, crests, collars and colours.
- Both models missed the same five: the order of stripes or bands, how many there are, and which way a sash goes. **A
  person has to check those.** Asked about one picture at a time, Gemini did read the horizontal bands well (two shirts
  tried), but not vertical stripes or sashes.
- Of the eight things Gemini said about untouched shirts, three were true. The other five were about a reference
  206 pixels wide: use one of at least 600.

## Drafts from Wikipedia

`draft` reads the infobox of season articles ("1994–95 FC Barcelona season"), whose shirts are drawings of 38 × 59
points in Commons. Code in `wikipedia/` turns them into layers, and `db/seed/kit-periods.json` says who made and who
sponsored the shirt. No model is asked: Gemini 2.5 Flash took the contour of the neck for a black collar, and code does
not. It keeps the drafts there are, which someone may have corrected; `--force` writes
again those nobody has corrected or approved.

Measured in December 2026 with 50 clubs and one season of each between 1980 and 2002, picked by a hash:

| Part                             | Right | Wrong, or of other years | Missing |
| -------------------------------- | ----- | ------------------------ | ------- |
| Cloth: colours, stripes, sleeves | 35    | 15                       | –       |
| Neck: shape and colours          | 45    | 5                        | –       |

That is by eye against Wikipedia's drawing. **Photos of the real shirts are harder on them**, so do not publish a draft
that nobody has put next to one. 33 of the 50 were:

| Part                             | Differ from the photo, of 33 |
| -------------------------------- | ---------------------------- |
| Cloth: colours, stripes, sleeves | 23                           |
| Neck: shape and colours          | 15                           |
| Crest: version, colours          | 19                           |

All 50 were then corrected by hand with a photo of each. Their notes say so, and `draft --force` leaves them alone.

- What is still different is in the notes of each spec: mostly prints that are simplified or not drawn.
- Badges of leagues and cups on the sleeves are left out.
- Three photos are weaker than the rest: Palmeiras 1996 is 250 pixels wide, and those of Watford 1992 and Manchester
  United 1995 are from the season before.
- Shirts photographed with long sleeves are drawn with short ones.
- All 50 have a maker's logo and a crest. 45 have a sponsor and the other five had none.
- Most of the wrong crests are the club's crest of those years, but not the version sewn on that shirt.
- `wikipedia/looked-at.json` says what was wrong in each draft. It goes to the notes of a draft that is written again.
- The reader was improved while looking at these same 50, so expect somewhat worse from others.
- What fails is thin: lines of one point, tapes with logos, prints, and sleeves with several designs.
- Which years each logo of a maker or a sponsor is right for (`wikipedia/logos.ts`) was mostly written from memory,
  except for the versions seen in the photos. Check it when approving.
- Commons allows some 17 to 45 files every ten minutes. When it says no, wait and run it again.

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
- oldfootballshirts.com lets scripts in (`robots.txt`, December 2026) and has photos of the shirts themselves. One page
  at a time, for the shirts being drawn, and never the whole site.
- Football Kit Archive, Classic Football Shirts, Vintage Football Shirts and Cult Kits are looked at by a person, one
  shirt at a time, and never by a script.
- Pictures of real shirts belong to whoever took them. They go in `.references/`, which is not in git, and are never
  published.

New cuts: `templates/build/README.md`.
