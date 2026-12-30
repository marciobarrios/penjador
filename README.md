# Penjador

A home for collections of vintage football shirts. Take a photo of a shirt: Penjador cuts it out, reads the crest, the
maker and the sponsor, checks them against its own catalogue, and hangs the shirt on your rail with its season.

"Penjador" is Catalan for "hanger". The app speaks Catalan, Spanish and English, and is in an invite-only beta.

## How a photo becomes a shirt

1. The browser shrinks the photo and uploads it. The server drops its metadata and stores it in a private bucket.
2. Two small background-removal models run on the server, and the better mask cuts the shirt out. When neither is good, the photo stays whole.
3. A vision model reads the shirt through Vercel AI Gateway: Gemini 2.5 Flash, or GPT-5 mini when it fails. One reading costs about $0.003.
4. The reading is compared with the years each club wore each maker and sponsor. That is what decides whether a field shows as confirmed, in conflict or unknown.
5. The person reviews everything and saves it.

## Stack

Next.js 16, React 19, TypeScript, Bun (packages, tests, lint, format and types), Tailwind CSS 4, coss ui on Base UI,
next-intl, and Neon for Postgres, sign-in and photo storage. It runs on Vercel.

## Run it

You need Bun 1.5 and a Neon branch with Auth and a private `photos` bucket. In the settings of Auth, sign-up and sign-in
with email have to be on: without them Neon answers 404 to the requests for a sign-in code.

```sh
bun install
cp .env.example .env.local   # fill it in
bun run db:migrate
bun scripts/seed.ts          # the catalogue
bun scripts/create-invite.ts # an invite for the first admin
bun run dev
```

`bun run verify` runs types, lint, format and unit tests. `bun run build && bun run test:e2e` tests the whole app in a browser.

[AGENTS.md](AGENTS.md) explains the layout and the rules of the code.

## Sources

Clubs come from [Wikidata](https://www.wikidata.org) (CC0). Makers and sponsors by season come from
[Wikipedia](https://en.wikipedia.org) (CC BY-SA 4.0); each entry links to the revision it was taken from.
The background models are U-2-Net and IS-Net, both Apache 2.0: see [models/README.md](models/README.md).
Penjador is not affiliated with any club, maker or archive.
