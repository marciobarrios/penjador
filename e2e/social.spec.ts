import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { AwsClient } from "aws4fetch";
import sharp from "sharp";
import { addClub, signInAsMember, sql } from "./helpers";
import type { Member } from "./helpers";

test.use({ locale: "en-GB" });

/** Storage is only needed to check that deleted files are gone. */
try {
  process.loadEnvFile(".env.local");
} catch {
  // Set in the environment then.
}

/** Sign-in codes are limited by network, so each browser here comes from its own. */
const network = () => ({ "x-real-ip": `e2e-${crypto.randomUUID().slice(0, 12)}` });

test.beforeEach(({ page }) => page.setExtraHTTPHeaders(network()));

type Club = Awaited<ReturnType<typeof addClub>>;

async function addKit(club: Club, season: number, kind = "home", maker = "Kappa") {
  const [kit] = await sql<{ id: number; slug: string }>(
    `insert into kits (slug, club_id, season_start, season_end, kind, maker, colors)
     values ($1, $2, $3, $3 + 1, $4, $5, '{red,white}') returning id, slug`,
    [`e2e-kit-${crypto.randomUUID().slice(0, 8)}`, club.id, season, kind, maker],
  );
  if (kit === undefined) {
    throw new Error("The kit was not created");
  }
  return kit;
}

async function addShirt(
  owner: Member,
  kit: { id: number },
  {
    visibility = "public",
    state = "owned",
    player = null,
    notes = "",
    priceCents = null,
  }: {
    visibility?: "public" | "private";
    state?: "owned" | "wishlist";
    player?: string | null;
    notes?: string;
    priceCents?: number | null;
  } = {},
): Promise<string> {
  const [shirt] = await sql<{ id: string }>(
    `insert into shirts (owner_id, kit_id, visibility, state, player, notes, price_cents)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [owner.id, kit.id, visibility, state, player, notes, priceCents],
  );
  if (shirt === undefined) {
    throw new Error("The shirt was not created");
  }
  return shirt.id;
}

async function addList(owner: Member, title: string, visibility: "public" | "private", shirts: Array<string>) {
  const [list] = await sql<{ id: string }>(
    "insert into lists (owner_id, title, visibility) values ($1, $2, $3) returning id",
    [owner.id, title, visibility],
  );
  if (list === undefined) {
    throw new Error("The list was not created");
  }
  for (const shirt of shirts) {
    // oxlint-disable-next-line no-await-in-loop -- in order, so the list has one
    await sql("insert into list_shirts (list_id, shirt_id) values ($1, $2)", [list.id, shirt]);
  }
  return list.id;
}

const follow = (follower: Member, followed: Member) =>
  sql("insert into follows (follower_id, followed_id, created_at) values ($1, $2, now() - interval '1 minute')", [
    follower.id,
    followed.id,
  ]);

/** Someone else, signed in, in a browser of their own. */
async function another(browser: Browser, name: string) {
  const page = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  return { page, member: await signInAsMember(page, name) };
}

const status = async (page: Page, path: string) => (await page.goto(path))?.status();

/** The address Next.js gave the picture of a page. It ends in a hash of the route. */
async function shareImage(page: Page, path: string): Promise<string> {
  await page.goto(path);
  const url = await page.locator('meta[property="og:image"]').getAttribute("content");
  const { pathname } = new URL(url ?? "");
  return pathname;
}

test("following and liking are counted and show up in activity", async ({ page, browser }) => {
  const reader = await signInAsMember(page, "Marta Puig");
  const { page: ownerPage, member: owner } = await another(browser, "Jordi Serra");
  const club = await addClub(`Unio ${owner.username}`);
  const shirt = await addShirt(owner, await addKit(club, 1992));

  await page.goto(`/@${owner.username}`);
  await expect(page.getByRole("link", { name: "0 followers" })).toBeVisible();
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  await expect(page.getByRole("link", { name: "1 follower" })).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "1 follower" }).click();
  await expect(page.getByRole("link", { name: /Marta Puig/ })).toBeVisible();

  await page.goto(`/shirt/${shirt}`);
  await page.getByRole("button", { name: "Like · 0 likes" }).click();
  await expect(page.getByRole("button", { name: "Like · 1 like" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await sql("select 1 from likes where shirt_id = $1", [shirt])).length).toBe(1);
  await page.goto(`/explore?q=${encodeURIComponent(club.name)}`);
  await expect(page.getByRole("button", { name: "Like · 1 like" })).toBeVisible();

  // The owner hears about both, once.
  await ownerPage.goto("/");
  await expect(ownerPage.getByRole("link", { name: /2 new notifications/ })).toBeVisible();
  await ownerPage.goto("/activity");
  await expect(ownerPage.getByText("started following you")).toBeVisible();
  await expect(ownerPage.getByText("likes your shirt")).toBeVisible();
  await expect(ownerPage.getByRole("link", { name: /new notification/ })).toHaveCount(0);
  await ownerPage.reload();
  await expect(ownerPage.getByRole("link", { name: /new notification/ })).toHaveCount(0);

  // What the followed person hangs next reaches the follower.
  await addShirt(owner, await addKit(club, 1993));
  await page.goto("/activity");
  await expect(page.getByText("Jordi Serra hung a shirt")).toBeVisible();

  const visitor = await browser.newPage({ locale: "en-GB" });
  await visitor.goto(`/shirt/${shirt}`);
  await visitor.getByRole("link", { name: "Like · 1 like" }).click();
  await visitor.waitForURL(`**/login?next=${encodeURIComponent(`/shirt/${shirt}`)}`);

  await page.goto(`/@${owner.username}`);
  await page.getByRole("button", { name: "Following" }).click();
  await expect(page.getByRole("link", { name: "0 followers" })).toBeVisible();
  await expect
    .poll(async () => (await sql("select 1 from follows where follower_id = $1", [reader.id])).length)
    .toBe(0);
  await visitor.close();
  await ownerPage.close();
});

test("a list takes anyone's shirts, and a kit can be wanted and reported", async ({ page, browser }) => {
  const member = await signInAsMember(page);
  const { page: ownerPage, member: owner } = await another(browser, "Laia Font");
  const club = await addClub(`Esportiu ${member.username}`);
  const kit = await addKit(club, 1996, "away", "Meyba");
  const shirt = await addShirt(owner, kit);

  await page.goto(`/shirt/${shirt}`);
  await page.getByRole("button", { name: "Add to a list" }).click();
  await page.getByRole("textbox", { name: "Name of a new list" }).fill("Away days");
  await page.getByRole("button", { name: "Create and add" }).click();
  const box = page.getByRole("checkbox", { name: "Away days" });
  await expect(box).toBeChecked();
  await box.click();
  await expect.poll(async () => (await sql("select 1 from list_shirts where shirt_id = $1", [shirt])).length).toBe(0);
  await box.click();
  await expect.poll(async () => (await sql("select 1 from list_shirts where shirt_id = $1", [shirt])).length).toBe(1);

  await page.goto("/lists");
  await page.getByRole("link", { name: /Away days/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Away days");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.locator('input[name="title"]').fill("Far from home");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Far from home");
  await page.getByRole("button", { name: `Remove from the list: ${club.name}` }).click();
  await expect(page.getByText("This list is empty")).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/lists");
  expect(await sql("select 1 from lists where owner_id = $1", [member.id])).toHaveLength(0);

  await page.goto(`/kits/${kit.slug}`);
  await expect(page.getByRole("heading", { name: "1 collector has it" })).toBeVisible();
  await page.getByRole("button", { name: "Suggest a correction" }).click();
  await page.getByRole("dialog").locator('textarea[name="note"]').fill("The maker was Kelme.");
  await page.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Sent. Thank you.")).toBeVisible();
  expect(
    await sql("select 1 from reports where reporter_id = $1 and target_type = 'kit' and reason = 'wrong_data'", [
      member.id,
    ]),
  ).toHaveLength(1);

  // A day has room for ten reports and no more.
  await sql(
    `insert into reports (reporter_id, target_type, target_id, reason)
     select $1, 'kit', n::text, 'wrong_data' from generate_series(1, 9) n`,
    [member.id],
  );
  await page.goto(`/shirt/${shirt}`);
  await page.getByRole("button", { name: "Report" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Too many attempts")).toBeVisible();

  // Wanting it starts from what the catalogue knows.
  await page.goto(`/kits/${kit.slug}`);
  await page.getByRole("link", { name: "I want it" }).click();
  await expect(page.locator('input[name="season"]')).toHaveValue("1996");
  await expect(page.locator('input[name="maker"]')).toHaveValue("Meyba");
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL("**/shirt/*");
  expect(
    await sql("select 1 from shirts where owner_id = $1 and kit_id = $2 and state = 'wishlist'", [member.id, kit.id]),
  ).toHaveLength(1);
  await page.goto(`/kits/${kit.slug}`);
  await expect(page.getByRole("heading", { name: "1 collector wants it" })).toBeVisible();

  // A merged entry sends people to the one it became.
  const merged = await addKit(club, 1996, "goalkeeper");
  await sql("update kits set status = 'merged', merged_into = $2 where id = $1", [merged.id, kit.id]);
  await page.goto(`/kits/${merged.slug}`);
  await page.waitForURL(`**/kits/${kit.slug}`);
  await ownerPage.close();
});

test("what is private is nowhere for anyone else", async ({ page, browser }) => {
  const reader = await signInAsMember(page, "Marta Puig");
  const { page: ownerPage, member: owner } = await another(browser, "Pau Riera");
  const { page: hiddenPage, member: hidden } = await another(browser, `Ocult ${reader.username}`);
  await sql("update profiles set visibility = 'private' where user_id = $1", [hidden.id]);
  const club = await addClub(`Obert ${owner.username}`);
  const secretClub = await addClub(`Secret ${owner.username}`);
  const kit = await addKit(club, 1998);
  const secretKit = await addKit(secretClub, 1987, "away", "Errea");
  await follow(reader, owner);
  const shirt = await addShirt(owner, kit, { player: "Visibleplayer" });
  const secret = await addShirt(owner, secretKit, { visibility: "private", player: "Hiddenplayer" });
  await addShirt(owner, kit, { visibility: "private", state: "wishlist" });
  // Someone with a private profile has the same shirt, wants it, likes it and follows its owner.
  await addShirt(hidden, kit);
  await addShirt(hidden, kit, { state: "wishlist" });
  await sql("insert into likes (user_id, shirt_id) values ($1, $2)", [hidden.id, shirt]);
  await follow(hidden, owner);
  const secretList = await addList(owner, `Amagada ${owner.username}`, "private", [shirt]);
  const openList = await addList(owner, `Oberta ${owner.username}`, "public", [shirt, secret]);
  const image = await shareImage(page, `/shirt/${shirt}`);
  const profileImage = await shareImage(page, `/@${owner.username}`);

  const visitor = await browser.newPage({ locale: "en-GB" });
  for (const viewer of [visitor, page]) {
    // oxlint-disable-next-line no-await-in-loop -- one person at a time, in one tab each
    await test.step(viewer === visitor ? "a visitor" : "another member", async () => {
      expect(await status(viewer, `/shirt/${secret}`)).toBe(404);
      expect(await status(viewer, `/lists/${secretList}`)).toBe(404);
      expect(await status(viewer, `/kits/${secretKit.slug}`)).toBe(404);
      expect(await status(viewer, `/@${hidden.username}`)).toBe(404);

      await viewer.goto("/explore?q=Hiddenplayer");
      await expect(viewer.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(viewer.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);
      await viewer.goto(`/explore?q=${encodeURIComponent(secretClub.name)}`);
      await expect(viewer.locator(`a[href="/kits/${secretKit.slug}"]`)).toHaveCount(0);
      await expect(viewer.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);
      await viewer.goto(`/explore?q=${encodeURIComponent(`Ocult ${reader.username}`)}`);
      await expect(viewer.locator(`a[href="/@${hidden.username}"]`)).toHaveCount(0);
      // The filter menus only offer what public shirts have.
      await viewer.goto("/explore");
      await expect(viewer.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);

      await viewer.goto(`/clubs/${secretClub.slug}`);
      await expect(viewer.getByText("Nobody has added a kit of this team yet.")).toBeVisible();
      await expect(viewer.getByText("No public shirts of this team yet.")).toBeVisible();

      await viewer.goto(`/kits/${kit.slug}`);
      await expect(viewer.getByRole("heading", { name: "1 collector has it" })).toBeVisible();
      await expect(viewer.getByText("Nobody is looking for it")).toBeVisible();

      await viewer.goto(`/shirt/${shirt}`);
      await expect(viewer.getByRole(viewer === visitor ? "link" : "button", { name: "Like · 0 likes" })).toBeVisible();

      await viewer.goto(`/lists/${openList}`);
      await expect(viewer.getByText("1 shirt", { exact: false }).first()).toBeVisible();
      await expect(viewer.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);
      await viewer.goto("/lists");
      await expect(viewer.getByText(`Amagada ${owner.username}`)).toHaveCount(0);

      await viewer.goto(`/@${owner.username}`);
      await expect(viewer.getByText("1 shirt", { exact: true }).first()).toBeVisible();
      await expect(viewer.getByText(`Amagada ${owner.username}`)).toHaveCount(0);
      await expect(viewer.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);
      await viewer.goto(`/@${owner.username}/followers`);
      await expect(viewer.locator(`a[href="/@${hidden.username}"]`)).toHaveCount(0);

      expect((await viewer.request.get(image.replace(shirt, secret))).status()).toBe(404);
      expect((await viewer.request.get(profileImage.replace(owner.username, hidden.username))).status()).toBe(404);
    });
  }

  await page.goto("/activity");
  await expect(page.locator(`a[href="/shirt/${shirt}"]`)).toBeVisible();
  await expect(page.locator(`a[href="/shirt/${secret}"]`)).toHaveCount(0);
  await ownerPage.goto("/activity");
  await expect(ownerPage.getByText("Marta Puig started following you")).toBeVisible();
  await expect(ownerPage.getByText(`Ocult ${reader.username}`)).toHaveCount(0);

  const sitemap = await (await visitor.request.get("/sitemap.xml")).text();
  for (const path of [`/shirt/${shirt}`, `/lists/${openList}`, `/kits/${kit.slug}`, `/@${owner.username}`]) {
    expect(sitemap).toContain(`${path}<`);
  }
  for (const path of [secret, secretList, secretKit.slug, secretClub.slug, `/@${hidden.username}<`]) {
    expect(sitemap).not.toContain(path);
  }
  const picture = await visitor.request.get(image);
  expect(picture.status()).toBe(200);
  expect(picture.headers()["content-type"]).toBe("image/png");
  expect(picture.headers()["cache-control"]).toBe("no-store");
  expect((await visitor.request.get(profileImage)).status()).toBe(200);

  // The owner still has all of it.
  expect(await status(ownerPage, `/shirt/${secret}`)).toBe(200);
  expect(await status(ownerPage, `/lists/${secretList}`)).toBe(200);
  expect(await status(ownerPage, `/kits/${secretKit.slug}`)).toBe(200);

  // A whole profile made private, through the settings.
  await ownerPage.goto("/settings");
  await ownerPage.getByRole("combobox", { name: "Who can see your profile" }).click();
  await ownerPage.getByRole("option", { name: "Private" }).click();
  await ownerPage.getByRole("button", { name: "Save" }).click();
  await expect(ownerPage.getByText("Changes saved")).toBeVisible();
  for (const path of [`/@${owner.username}`, `/shirt/${shirt}`, `/lists/${openList}`, `/kits/${secretKit.slug}`]) {
    // oxlint-disable-next-line no-await-in-loop -- one tab
    expect(await status(visitor, path), path).toBe(404);
  }
  expect((await visitor.request.get(image)).status()).toBe(404);
  expect((await visitor.request.get(profileImage)).status()).toBe(404);
  const after = await (await visitor.request.get("/sitemap.xml")).text();
  expect(after).not.toContain(shirt);
  expect(after).not.toContain(openList);
  expect(after).not.toContain(`/@${owner.username}<`);
  await visitor.goto(`/clubs/${club.slug}`);
  await expect(visitor.locator(`a[href="/shirt/${shirt}"]`)).toHaveCount(0);
  await page.goto("/activity");
  await expect(page.getByText("Pau Riera")).toHaveCount(0);

  await visitor.close();
  await ownerPage.close();
  await hiddenPage.close();
});

test("the CSV has the whole collection and no formulas", async ({ page, browser }) => {
  const member = await signInAsMember(page);
  const club = await addClub(`Racing ${member.username}`);
  const kit = await addKit(club, 1989);
  await addShirt(member, kit, {
    visibility: "private",
    player: "+34 600",
    notes: '=HYPERLINK("http://example.com";"x")',
    priceCents: 4550,
  });

  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`penjador-${member.username}.csv`);
  const response = await page.request.get("/api/export");
  expect(response.headers()["content-type"]).toBe("text/csv; charset=utf-8");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  const csv = await response.text();
  expect(csv).toContain(`"${club.name}"`);
  expect(csv).toContain(`"'+34 600"`);
  expect(csv).toContain(`"'=HYPERLINK(""http://example.com"";""x"")"`);
  expect(csv).toContain('"45.5","EUR"');

  const { page: other } = await another(browser, "Nuri Vila");
  expect(await (await other.request.get("/api/export")).text()).not.toContain(club.name);
  const visitor = await browser.newPage();
  expect((await visitor.request.get("/api/export")).status()).toBe(401);
  await visitor.close();
  await other.close();
});

/** Whether the file is in the bucket. */
async function isStored(ownerId: string, photoId: string): Promise<boolean> {
  const { STORAGE_ENDPOINT: endpoint = "", STORAGE_KEY_ID = "", STORAGE_SECRET = "" } = process.env;
  const region = /[a-z]+-[a-z]+-\d/.exec(new URL(endpoint).hostname)?.[0] ?? "us-east-1";
  const client = new AwsClient({
    accessKeyId: STORAGE_KEY_ID,
    secretAccessKey: STORAGE_SECRET,
    region,
    service: "s3",
  });
  const response = await client.fetch(`${endpoint}/photos/${ownerId}/${photoId}/card.webp`);
  expect([200, 404]).toContain(response.status);
  return response.status === 200;
}

test("deleting an account leaves nothing behind", async ({ page, browser }) => {
  const member = await signInAsMember(page, "Arnau Pons");
  const { page: otherPage, member: other } = await another(browser, "Berta Mas");
  const club = await addClub(`Stadium ${member.username}`);
  const theirs = await addShirt(other, await addKit(club, 2001));
  const image = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#1d4fae" } })
    .png()
    .toBuffer();
  const uploaded = await page.request.post("/api/photos?kind=front", {
    data: image,
    headers: { "content-type": "image/png" },
  });
  const { data: photo }: { data: { id: string } } = await uploaded.json();
  const kit = await addKit(club, 2002);
  await sql("update kits set status = 'pending', created_by = $2 where id = $1", [kit.id, member.id]);
  const shirt = await addShirt(member, kit);
  await sql("update photos set shirt_id = $2 where id = $1", [photo.id, shirt]);
  await addList(member, "Mine", "public", [shirt, theirs]);
  await follow(member, other);
  await follow(other, member);
  await sql("insert into likes (user_id, shirt_id) values ($1, $2)", [member.id, theirs]);
  expect(await isStored(member.id, photo.id)).toBe(true);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "Delete for good" })).toBeDisabled();
  await dialog.getByRole("textbox").fill("not-me");
  await expect(dialog.getByRole("button", { name: "Delete for good" })).toBeDisabled();
  await dialog.getByRole("textbox").fill(member.username);
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  const [left] = await sql<Record<string, number>>(
    `select
       (select count(*)::int from neon_auth."user" where id = $1) as users,
       (select count(*)::int from neon_auth.session where "userId" = $1) as sessions,
       (select count(*)::int from neon_auth.account where "userId" = $1) as accounts,
       (select count(*)::int from profiles where user_id = $1) as profiles,
       (select count(*)::int from shirts where owner_id = $1) as shirts,
       (select count(*)::int from photos where owner_id = $1) as photos,
       (select count(*)::int from lists where owner_id = $1) as lists,
       (select count(*)::int from follows where follower_id = $1 or followed_id = $1) as follows,
       (select count(*)::int from likes where user_id = $1) as likes,
       (select count(*)::int from kits where id = $2) as kits`,
    [member.id, kit.id],
  );
  expect(left).toEqual({
    users: 0,
    sessions: 0,
    accounts: 0,
    profiles: 0,
    shirts: 0,
    photos: 0,
    lists: 0,
    follows: 0,
    likes: 0,
    kits: 0,
  });
  expect(await isStored(member.id, photo.id)).toBe(false);
  // The other person loses nothing.
  expect(await sql("select 1 from shirts where id = $1", [theirs])).toHaveLength(1);
  await otherPage.close();
});

test("Explore has shirts of the catalogue to look at, also by decade", async ({ page }) => {
  const club = await addClub(`Vitrina ${crypto.randomUUID().slice(0, 6)}`);
  await sql(
    `insert into kits (slug, club_id, season_start, season_end, kind, maker, colors, status)
     values ($1, $2, 1903, 1904, 'home', 'Acme', '{pink}', 'approved')`,
    [club.slug, club.id],
  );
  await sql(
    `insert into drawings (id, team, season, kind, version, status, club_id, first_year, last_year)
     values ($1, $2, '1903-04', 'home', '0123456789abcdef', 'approved', $3, 1903, 1903)`,
    [club.slug, club.name, club.id],
  );
  await page.goto("/explore");
  const catalogue = page.locator("section", { has: page.getByRole("heading", { name: "From the catalogue" }) });
  await expect(catalogue.getByRole("link").first()).toBeVisible();
  await page.goto("/explore?decade=1900");
  await expect(page.getByRole("link", { name: new RegExp(club.name) })).toBeVisible();
  await expect(page.getByText("Nothing here")).toHaveCount(0);
});
