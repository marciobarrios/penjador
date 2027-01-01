import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { addClub, askForCode, newEmail, setCode, signIn, signInAsMember, sql } from "./helpers";

test.use({ locale: "en-GB" });

const photoOfAShirt = () =>
  sharp({ create: { width: 600, height: 800, channels: 3, background: "#f4c518" } })
    .png()
    .toBuffer();

test("an invite opens an account, and only once", async ({ page }) => {
  const email = newEmail();
  const invite = email.slice(0, 12).toUpperCase();
  await sql("insert into invites (code, note) values ($1, 'e2e')", [invite]);
  await signIn(page, email);
  await page.waitForURL("**/welcome**");
  await page.locator('input[name="invite"]').fill("WRONG-CODE");
  await page.locator('input[name="displayName"]').fill("Marta");
  await page.locator('input[name="username"]').fill(invite.toLowerCase().replace("-", "_"));
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/invite/i).last()).toBeVisible();
  expect(await sql("select 1 from invites where code = $1 and uses = 0", [invite])).toHaveLength(1);
  await page.locator('input[name="invite"]').fill(invite.toLowerCase());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/");
  expect(await sql("select 1 from invites where code = $1 and uses = 1", [invite])).toHaveLength(1);
});

test("a photo becomes a shirt that can be corrected and deleted", async ({ page, browser }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Rovers ${member.username}`);
  // The reading itself is not tested here: it costs money and changes with the model.
  await page.route("**/api/scan", (route) =>
    route.fulfill({
      json: {
        ok: true,
        data: {
          scanId: crypto.randomUUID(),
          suggestion: {
            isShirt: true,
            teamName: club.name,
            club: { ...club, country: "ES", kind: "club" },
            otherClubs: [],
            season: 1998,
            kind: "away",
            maker: "Kelme",
            sponsor: "Pinturas Lepanto",
            colors: ["yellow", "green"],
            pattern: "sash",
            player: "Puskas",
            number: "10",
            longSleeves: true,
            check: { maker: "confirmed", sponsor: "unknown", season: "unknown", range: { start: 1995, end: 1999 } },
            source: { from: "photos", url: "https://example.com/shirt", start: 1998, end: 1999 },
            lookalikes: [
              { club: { ...club, country: "ES", kind: "club" }, season: 1996, end: 1998, kind: "third", url: null },
            ],
          },
        },
      },
    }),
  );
  await page.goto("/add");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "shirt.png", mimeType: "image/png", buffer: await photoOfAShirt() });
  await expect(page.locator('input[name="season"]')).toHaveValue("1998");
  await expect(page.locator('input[name="player"]')).toBeVisible();
  // It says where the season comes from until the person changes it.
  const source = page.locator('a[href="https://example.com/shirt"]');
  await expect(source).toBeVisible();
  await page.getByRole("button", { name: "1996-98 · Third" }).click();
  await expect(page.locator('input[name="season"]')).toHaveValue("1996");
  await expect(source).toHaveCount(0);
  await page.locator('input[name="season"]').fill("1998");
  await page.getByRole("switch", { name: /Let the studio look/ }).click();
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL("**/shirt/*");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`${club.name} 1998-99`);
  await expect(page.getByText("Pinturas Lepanto")).toBeVisible();
  const url = page.url();
  expect(await sql("select lends_photos from shirts where owner_id = $1", [member.id])).toEqual([
    { lends_photos: true },
  ]);

  // Visitors see it too, with its photo.
  const visitor = await browser.newPage({ locale: "en-GB" });
  await visitor.goto(url);
  await expect(visitor.getByText("Pinturas Lepanto")).toBeVisible();
  const photo = await visitor.locator("main img").first().getAttribute("src");
  expect((await visitor.request.get(photo ?? "")).status()).toBe(200);

  await page.goto(`${url}/edit`);
  await page.locator('input[name="season"]').fill("1996");
  await page.locator('input[name="price"]').fill("45,50");
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1996-97");
  await expect(page.getByText("45.50")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("1996-97").first()).toBeVisible();
  await expect(visitor.getByText("45.50")).toHaveCount(0);
  // The season corrected leaves no empty entry behind in the catalogue.
  expect(await sql("select season_start from kits where club_id = $1", [club.id])).toEqual([{ season_start: 1996 }]);

  // Once private, nobody else gets the page or the photo.
  await sql("update shirts set visibility = 'private' where owner_id = $1", [member.id]);
  expect((await visitor.goto(url))?.status()).toBe(404);

  await page.goto(`${url}/edit`);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.waitForURL((to) => to.pathname === "/");
  expect(await sql("select 1 from kits where club_id = $1", [club.id])).toHaveLength(0);
  expect(await sql("select 1 from photos where owner_id = $1", [member.id])).toHaveLength(0);
  await visitor.close();
});

test("a shirt without a photo needs a team and hangs as a drawing", async ({ page }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Athletic ${member.username}`);
  await page.goto("/add");
  await page.getByRole("button", { name: /without/i }).click();
  await page.getByRole("combobox", { name: "Team" }).fill(club.name);
  await page.getByRole("option", { name: club.name }).click();
  await page.locator('input[name="season"]').fill("1984");
  await page.getByRole("button", { name: "Red", exact: true }).click();
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL("**/shirt/*");
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(club.name) })).toBeVisible();
});

test("a shirt is added by searching for it, and one we lack asks for a photo", async ({ page }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Juventud ${member.username}`);
  await sql(
    `insert into kits (slug, club_id, season_start, season_end, kind, maker, status)
     values ($1 || '-1998-home', $2, 1998, 1999, 'home', 'Kelme', 'approved'),
       ($1 || '-1998-away', $2, 1998, 1999, 'away', 'Kelme', 'approved')`,
    [club.slug, club.id],
  );
  const search = async (text: string) => {
    await page.goto("/add");
    await page.getByRole("searchbox").fill(text);
    await page.getByRole("searchbox").press("Enter");
    await page.waitForURL("**/add?q=*");
  };
  const results = page.getByRole("main").getByRole("link", { name: club.name });

  await search(`${club.name} 2005`);
  await expect(page.getByText(`We don't have “${club.name} 2005” yet`)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toBeAttached();
  await expect(results).toHaveCount(2);
  // Without a photo, what was searched for is already filled in.
  await page.getByRole("button", { name: /without/i }).click();
  await expect(page.locator('input[name="season"]')).toHaveValue("2005");
  await expect(page.getByRole("combobox", { name: "Team" })).toHaveValue(club.name);

  await search(`${club.name} 1999`);
  await expect(results).toHaveCount(2);
  await search(`${club.name} 98/99 away`);
  await expect(results).toHaveCount(1);
  await results.click();
  await expect(page.locator('input[name="season"]')).toHaveValue("1998");
  await page.getByRole("combobox", { name: "Condition" }).click();
  await page.getByRole("option", { name: "New with tags" }).click();
  await page.getByRole("switch", { name: "Signed" }).click();
  await page.getByRole("switch", { name: "Limited edition" }).click();
  await page.locator('form button[type="submit"]').last().click();
  await page.waitForURL("**/shirt/*");
  await expect(page.getByText("New with tags")).toBeVisible();
  await expect(page.getByText("Signed", { exact: true })).toBeVisible();
  await expect(page.getByText("Limited edition")).toBeVisible();
  await page.goto(`${page.url()}/edit`);
  await expect(page.getByRole("switch", { name: "Signed" })).toBeChecked();
  await page.getByRole("switch", { name: "Signed" }).click();
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(
    await sql(
      `select s.condition, s.is_signed, s.is_limited, k.kind from shirts s join kits k on k.id = s.kit_id
       where s.owner_id = $1`,
      [member.id],
    ),
  ).toEqual([{ condition: "new", is_signed: false, is_limited: true, kind: "away" }]);
});

test("a session due for renewal is renewed without an error", async ({ page, context }) => {
  const member = await signInAsMember(page);
  await sql(
    `update neon_auth.session set "updatedAt" = now() - interval '3 days', "expiresAt" = now() + interval '4 days'
     where "userId" = $1`,
    [member.id],
  );
  await context.clearCookies({ name: /session_data/ });
  const response = await page.goto("/add");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/add$/);
  const [session] = await sql<{ days: number }>(
    `select extract(day from "expiresAt" - now())::int as days from neon_auth.session where "userId" = $1`,
    [member.id],
  );
  expect(session?.days).toBeGreaterThanOrEqual(6);
});

test("what the shared catalogue entry keeps is said, not swallowed", async ({ page }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Racing ${member.username}`);
  const fill = async (sponsor: string) => {
    await page.goto("/add");
    await page.getByRole("button", { name: /without/i }).click();
    await page.getByRole("combobox", { name: "Team" }).fill(club.name);
    await page.getByRole("option", { name: club.name }).click();
    await page.locator('input[name="season"]').fill("1992");
    await page.locator('input[name="sponsor"]').fill(sponsor);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL("**/shirt/*");
  };
  await fill("Opel");
  await expect(page.getByText("It's on the rail")).toBeVisible();
  const shirtUrl = page.url();

  // While nobody else uses the entry, whoever made it can correct all of it.
  await page.goto(`${shirtUrl}/edit`);
  await page.getByRole("switch", { name: "Single year" }).click();
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  // The toast appears before the redirect, so the shirt address is the one captured above.
  await page.waitForURL(shirtUrl);
  const kit = () => sql("select sponsor, season_end from kits where club_id = $1", [club.id]);
  expect(await kit()).toEqual([{ sponsor: "Opel", season_end: 1992 }]);

  // Once reviewed, it keeps its data and says so.
  await sql("update kits set status = 'approved' where club_id = $1", [club.id]);
  await page.goto(`${shirtUrl}/edit`);
  await page.locator('input[name="sponsor"]').fill("Fly Emirates");
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText("Saved with the catalogue entry")).toBeVisible();
  await expect(page.getByText("keeps its own: sponsor.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "See the entry" }).click();
  await page.waitForURL("**/kits/*");
  await expect(page.getByRole("button", { name: "Suggest a correction" })).toBeVisible();
  expect(await kit()).toEqual([{ sponsor: "Opel", season_end: 1992 }]);
});

test("uploads at the same time cannot go over the limit, and a photo is cut out once", async ({ page }) => {
  const member = await signInAsMember(page);
  await sql(
    "insert into photos (owner_id, kind, width, height) select $1, 'label', 10, 10 from generate_series(1, 38)",
    [member.id],
  );
  const bytes = await photoOfAShirt();
  const uploads = await Promise.all(
    Array.from({ length: 6 }, () =>
      page.request.post("/api/photos?kind=front", { headers: { "content-type": "image/png" }, data: bytes }),
    ),
  );
  const stored = uploads.filter((upload) => upload.ok());
  expect(stored).toHaveLength(2);
  expect(uploads.filter((upload) => upload.status() === 429)).toHaveLength(4);
  const { data }: { data: { id: string } } = await stored[0].json();
  const cuts = await Promise.all(
    Array.from({ length: 3 }, () => page.request.post("/api/cutout", { data: { photoId: data.id } })),
  );
  expect(cuts.filter((cut) => cut.ok())).toHaveLength(1);
  expect(cuts.filter((cut) => cut.status() === 404)).toHaveLength(2);
});

test("search finds names with any accent, typed with or without it", async ({ page }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Dinamo ${member.username}`);
  const names = ["Šuker", "Ibrahimović", "Ødegaard", "Łukasz Đorđević", "Ñíguez", "Yıldız", "Großkreutz"];
  for (const [index, name] of names.entries()) {
    const [kit] = await sql<{ id: number }>(
      `insert into kits (slug, club_id, season_start, season_end, kind) values ($1, $2, $3, $3 + 1, 'home') returning id`,
      [`${club.slug}-${index}`, club.id, 1990 + index],
    );
    await sql("insert into shirts (owner_id, kit_id, player) values ($1, $2, $3)", [member.id, kit?.id, name]);
  }
  const typed = ["suker", "ibrahimovic", "odegaard", "dordevic", "niguez", "yildiz", "grosskreutz"];
  for (const text of [...names, ...typed]) {
    const index = names.includes(text) ? names.indexOf(text) : typed.indexOf(text);
    await page.goto(`/explore?q=${encodeURIComponent(`${text} ${club.name}`)}`);
    await expect(page.getByText(`${1990 + index}-${91 + index}`).first(), text).toBeVisible();
  }
});

test("a sign-in code stops working after a few wrong tries", async ({ page }) => {
  await page.goto("/login");
  const email = newEmail();
  await page.locator('input[name="email"]').fill(email);
  await askForCode(page);
  const code = page.locator('input[name="code"]');
  await setCode(email);
  for (const wrong of ["000001", "000002", "000003", "000004"]) {
    await code.fill(wrong);
    await expect(code).toHaveValue("");
  }
  await code.fill("123456");
  await expect(page.getByText(/code/i).last()).toBeVisible();
  await expect(code).toHaveValue("");
  await expect(page).toHaveURL(/\/login/);
});
