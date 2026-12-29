import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { addClub, newEmail, signIn, signInAsMember, sql } from "./helpers";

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
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL("**/shirt/*");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`${club.name} 1998-99`);
  await expect(page.getByText("Pinturas Lepanto")).toBeVisible();
  const url = page.url();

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
