# Penjador

A web app for collectors of vintage football shirts. You upload a photo; the app cuts the shirt out, an AI model reads it,
the reading is checked against the catalogue, and the shirt hangs on your rail. "Penjador" is Catalan for "hanger".

Everything in this repository is in English. The interface is in Catalan, Spanish and English.

## Commands

| Command              | What it does                                                                       |
| -------------------- | ---------------------------------------------------------------------------------- |
| `bun run dev`        | Development server                                                                 |
| `bun run verify`     | Types, lint, format and unit tests. Run it before every commit                     |
| `bun run test:e2e`   | Playwright against a production build (`bun run build` first) and the dev database |
| `bun run studio`     | Makes the pictures of the catalogue's shirts: see `studio/README.md`               |
| `bun run db:migrate` | Applies `db/migrations/*.sql`, in order, once each                                 |

`NEXT_DIST_DIR=.next-x PORT=3211` lets a second build and server run next to the first one.
Next.js 16 differs from what you may remember: read the page you need in `node_modules/next/dist/docs/` first.

## Layout

- `src/app/(app)`: pages with the app's header. Public unless they call `requireViewer`. `(auth)`: sign-in and invites. `admin`: `requireAdmin`, except `admin/drawings`: `requireSuperadmin`.
- `src/server`: database, storage, AI and sessions. Every file starts with `import "server-only"`.
- `src/actions`: server actions. Each one checks the viewer and parses its input with zod, and returns a `Result` (`src/lib/result.ts`). Call them with `useAction`.
- `src/components/ui`: coss ui components on Base UI, as published. Do not edit them, except `spinner.tsx`, whose label is translated. `components/app` and `components/shirt` are ours.
- `src/lib`: pure code shared by server and client.
- `studio`: makes the pictures of the catalogue's shirts, on a computer and not on the server. The app does not import it.
- `messages/<locale>/<area>.json`: every visible text, in the three languages. A unit test checks that they have the same keys.
- `db/migrations`: plain SQL, forward only. `db/seed`: the catalogue, built by `scripts/` from Wikidata and Wikipedia.

## Rules

- **Privacy.** A private shirt, photo, list or profile looks to everyone else as if it did not exist: 404, never "forbidden", and it counts nowhere, except in what only admins see. Queries for shirts use `VISIBLE_SHIRT` from `src/server/shirts.ts`. What someone paid is only for them. What an admin hides (`hidden_at`) stays private until an admin allows it.
- **Superadmin.** Above the admins. They decide on the pictures of the studio, and nobody can change their account from the web: `scripts/set-superadmin.ts` does. For an admin who is not one, `/admin/drawings` does not exist.
- **Photos of real shirts in the studio** belong to other people. They stay in the private bucket and in `studio/.references/`, which git ignores, and only superadmins see them. Never commit or publish them. The photos that owners lend (`lends_photos`) are only looked at while drawing.
- **SQL.** Parameters always, never text put together with values. Several writes that belong together go in `transaction`.
- **The catalogue.** A kit is `pending` until an admin approves it. Approving a picture of the studio adds the kits of its seasons, by a trigger (`add_kits_of_drawing`). People's shirts point to a kit; correcting one that others use is for admins. The person is told what the entry kept (`SavedKit`).
- **AI is a suggestion.** Its answer is never saved without the person seeing it. Trust comes from the cross-check with the catalogue, not from the model.
- **Recognising a shirt.** `identify.ts` reads the photo, checks it against the catalogue, and `match-shirt.ts` compares it with pictures of that club's shirts: ours, and those listed in oldfootballshirts.com. Only when none is the same it searches the web, with what was read and never with the photo. The form says where the season comes from (`Source`).
- **oldfootballshirts.com**: one page for each club, asked for when somebody adds a shirt of it and kept 90 days. Its photos are fetched to compare and never stored or shown.
- **Football Kit Archive** is linked to, never fetched. Neither are Classic Football Shirts, Vintage Football Shirts and Cult Kits.
- **Pictures of the studio.** A superadmin approves them, or `studio approve-reviewed` after two clean independent reviews (`is_automatic`); what a person puts back to wait stays for a person (`automatic_version`). Everybody sees the approved ones, in the technique of `DEFAULT_TECHNIQUE` (`src/lib/drawing.ts`). `kit_drawings` says which entry each one is of. The person's own photo always goes first.
- Do not log or commit secrets, emails or sign-in codes.

## Design

The rail in a changing room: pale wall (`--background`), dark ink, a steel tube, woven labels, one yellow accent.
Shirts are the colour on the page, so everything else stays quiet. Headings are condensed and heavy (`font-extrabold`); body text is plain.
Photos use `ShirtImage`; lists of shirts use `Rail` or `ShirtGrid`. Tailwind values come from the scale: arbitrary values fail the lint.
Every page works at 390 px wide, with a keyboard, and with reduced motion.
