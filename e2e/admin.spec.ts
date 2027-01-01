import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import type { Page, Request } from "@playwright/test";
import sharp from "sharp";
import { addClub, askForCode, newEmail, setCode, signInAsMember, sql } from "./helpers";
import type { Member } from "./helpers";

// Nothing here approves, merges or edits a real catalogue entry: every test makes its own clubs.

/** Sign-in codes are limited per network. Each browser here pretends to have its own, so runs do not add up. */
const network = () => ({ "x-real-ip": `e2e-${crypto.randomUUID().slice(0, 12)}` });
test.use({ locale: "en-GB", extraHTTPHeaders: network() });

const unique = () => crypto.randomUUID().slice(0, 8);

async function signInAsAdmin(page: Page, name = "Laia Admin"): Promise<Member> {
  const admin = await signInAsMember(page, name);
  await sql("update profiles set role = 'admin' where user_id = $1", [admin.id]);
  return admin;
}

async function addKit(clubId: number, season: number, kind = "home", status = "pending"): Promise<number> {
  const [kit] = await sql<{ id: number }>(
    `insert into kits (slug, club_id, season_start, season_end, kind, status)
     values ($1, $2, $3, $3 + 1, $4, $5) returning id`,
    [`e2e-${unique()}`, clubId, season, kind, status],
  );
  return kit?.id ?? 0;
}

async function addShirt(ownerId: string, kitId: number, visibility = "public"): Promise<string> {
  const [shirt] = await sql<{ id: string }>(
    "insert into shirts (owner_id, kit_id, visibility) values ($1, $2, $3) returning id",
    [ownerId, kitId, visibility],
  );
  return shirt?.id ?? "";
}

const kitRow = async (id: number) => {
  const [kit] = await sql<{ status: string; merged_into: number | null }>(
    "select status, merged_into from kits where id = $1",
    [id],
  );
  return kit;
};

/** Runs `act` and returns the server action it called, to call it again as somebody else. */
async function actionOf(page: Page, act: () => Promise<void>): Promise<Request> {
  const sent = page.waitForRequest((request) => request.headers()["next-action"] !== undefined);
  await act();
  const request = await sent;
  await request.response();
  return request;
}

async function replay(page: Page, request: Request, body = request.postData() ?? ""): Promise<string> {
  const headers = request.headers();
  const response = await page.request.post(request.url(), {
    headers: {
      "next-action": headers["next-action"] ?? "",
      "content-type": headers["content-type"] ?? "",
      accept: "text/x-component",
      origin: new URL(request.url()).origin,
    },
    data: body,
  });
  return response.text();
}

/** Confirms, and waits for the dialog to go: while it is open, the page behind it has no roles to look for. */
async function confirm(page: Page, name: string): Promise<void> {
  await page.getByRole("alertdialog").getByRole("button", { name }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
}

test("members and visitors get a 404 everywhere and cannot call the actions", async ({ page, browser }) => {
  await signInAsAdmin(page);
  const club = await addClub(`Rovers ${unique()}`);
  const kit = await addKit(club.id, 1990);
  const memberPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  const member = await signInAsMember(memberPage);
  const visitor = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });

  const paths = [
    "/admin",
    "/admin/catalogue",
    `/admin/catalogue/${kit}`,
    "/admin/clubs",
    `/admin/clubs/${club.id}`,
    "/admin/people",
    `/admin/people/${member.id}`,
    "/admin/invites",
    "/admin/scans",
    "/admin/reports",
    "/admin/log",
  ];
  for (const other of [memberPage, visitor]) {
    for (const path of paths) {
      const response = await other.goto(path);
      expect(response?.status(), path).toBe(404);
      // Not even the title says what is there.
      await expect(other).not.toHaveTitle(/Overview|Shirts|Clubs|People|Invites|Readings|Reports|Change log/);
    }
  }

  await page.goto(`/admin/catalogue/${kit}`);
  const approve = await actionOf(page, () => page.getByRole("button", { name: "Approve", exact: true }).click());
  await page.goto(`/admin/people/${member.id}`);
  const suspend = await actionOf(page, async () => {
    await page.getByRole("button", { name: "Suspend", exact: true }).click();
    await confirm(page, "Suspend");
  });
  await sql("update kits set status = 'pending' where id = $1", [kit]);
  await sql("update profiles set suspended_at = null where user_id = $1", [member.id]);

  for (const request of [approve, suspend]) {
    expect(await replay(memberPage, request)).toContain('"error":"forbidden"');
    expect(await replay(visitor, request)).toContain('"error":"signed_out"');
  }
  expect((await kitRow(kit))?.status).toBe("pending");
  expect(await sql("select 1 from profiles where user_id = $1 and suspended_at is null", [member.id])).toHaveLength(1);
  // The same request does work for an admin, so the refusals above are about who asked.
  expect(await replay(page, approve)).toContain('"ok":true');
  expect((await kitRow(kit))?.status).toBe("approved");
  await memberPage.close();
  await visitor.close();
});

test("entries are approved one by one or several at once", async ({ page }) => {
  const admin = await signInAsAdmin(page);
  const club = await addClub(`Wanderers ${unique()}`);
  const kits = await Promise.all([addKit(club.id, 1984), addKit(club.id, 1990), addKit(club.id, 1996)]);

  await page.goto(`/admin/catalogue/${kits[0]}`);
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText("Approved").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);

  await page.goto(`/admin/catalogue?q=${encodeURIComponent(club.name)}&status=pending`);
  await expect(page.getByRole("row")).toHaveCount(3);
  await page.getByRole("checkbox", { name: "Select all pending" }).click();
  await page.getByRole("button", { name: "Approve 2" }).click();
  await expect(page.getByText("No shirt matches these filters.")).toBeVisible();
  for (const kit of kits) {
    expect((await kitRow(kit))?.status).toBe("approved");
  }
  expect(await sql("select 1 from admin_log where admin_id = $1 and action = 'kit_approve'", [admin.id])).toHaveLength(
    3,
  );
});

test("merging moves the shirts, leaves no chains and copes with the one-per-season rule", async ({ page }) => {
  const admin = await signInAsAdmin(page);
  const club = await addClub(`United ${unique()}`);
  const stays = await addKit(club.id, 1998);
  const goes = await addKit(club.id, 1999);
  const older = await addKit(club.id, 2005);
  await sql("update kits set status = 'merged', merged_into = $2 where id = $1", [older, goes]);
  await sql("update kits set maker = 'Kelme' where id = $1", [goes]);
  const shirt = await addShirt(admin.id, goes, "private");

  await page.goto(`/admin/catalogue/${stays}`);
  await page.getByRole("button", { name: "Bring it here" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("1 shirt moves to it");
  await confirm(page, "Merge");
  await expect(page.getByRole("heading", { name: "1 shirt uses it" })).toBeVisible();

  expect(await sql("select kit_id from shirts where id = $1", [shirt])).toEqual([{ kit_id: stays }]);
  expect(await kitRow(goes)).toEqual({ status: "merged", merged_into: stays });
  expect(await kitRow(older)).toEqual({ status: "merged", merged_into: stays });
  expect(await sql("select maker from kits where id = $1", [stays])).toEqual([{ maker: "Kelme" }]);
  await page.goto(`/admin/catalogue/${goes}`);
  await expect(page.getByRole("link", { name: "another one" })).toHaveAttribute("href", `/admin/catalogue/${stays}`);

  // The merged entry no longer holds its season, so another one can take it, but not the season of a living one.
  const other = await addKit(club.id, 2001);
  await page.goto(`/admin/catalogue/${other}`);
  await page.locator('input[name="season"]').fill("1998");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("It already exists.")).toBeVisible();
  await page.locator('input[name="season"]').fill("1999");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(await sql("select season_start, season_end from kits where id = $1", [other])).toEqual([
    { season_start: 1999, season_end: 2000 },
  ]);
});

test("a club can be added, corrected and given makers and sponsors", async ({ page }) => {
  const admin = await signInAsAdmin(page);
  const name = `E2E Racing ${unique()}`;
  await page.goto("/admin/clubs");
  await page.getByRole("button", { name: "Add team" }).click();
  await page.getByRole("dialog").locator('input[name="name"]').fill(name);
  await page.getByRole("dialog").locator('input[name="country"]').fill("fr");
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await page.waitForURL(/\/admin\/clubs\/\d+$/);
  const id = Number(page.url().split("/").at(-1));

  await page.locator('textarea[name="aliases"]').fill("Les Merlús\n\n FC Ébène ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const [club] = await sql<{ country: string; aliases: Array<string>; search: string }>(
    "select country, aliases, search from clubs where id = $1",
    [id],
  );
  expect(club?.country).toBe("FR");
  expect(club?.aliases).toEqual(["Les Merlús", "FC Ébène"]);
  expect(club?.search).toContain("les merlus");

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add period" }).click();
  await dialog.locator('input[name="value"]').fill("ADIDAS");
  await dialog.locator('input[name="startYear"]').fill("1990");
  await dialog.locator('input[name="endYear"]').fill("1994");
  await dialog.locator('input[name="sourceUrl"]').fill("https://example.com/kits");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: /^Adidas/ })).toBeVisible();
  await page.getByRole("button", { name: "Edit period: Adidas" }).click();
  await dialog.locator('input[name="endYear"]').fill("1996");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "1990–1996" })).toBeVisible();
  expect(await sql("select value_key, end_year from club_kit_periods where club_id = $1", [id])).toEqual([
    { value_key: "adidas", end_year: 1996 },
  ]);
  await page.getByRole("button", { name: "Delete: Adidas" }).click();
  await confirm(page, "Delete");
  await expect(page.getByText("Nothing yet.", { exact: false })).toBeVisible();

  await page.goto("/admin/log");
  await expect(page.getByRole("row").filter({ hasText: name })).toHaveCount(5);
  expect(await sql("select 1 from admin_log where admin_id = $1", [admin.id])).toHaveLength(5);
});

/** Signs in on the login page that is open, so that it keeps where it was going. */
async function signInHere(page: Page, email: string): Promise<void> {
  await page.locator('input[name="email"]').fill(email);
  await askForCode(page);
  await setCode(email);
  await page.locator('input[name="code"]').fill("123456");
}

async function join(page: Page, code: string): Promise<string> {
  const email = newEmail();
  const username = email.slice(0, 12).replace("-", "_");
  await page.goto(`/welcome?invite=${code}`);
  await expect(page).toHaveURL(/\/login\?next=/);
  await signInHere(page, email);
  await page.waitForURL("**/welcome**");
  await expect(page.locator('input[name="invite"]')).toHaveValue(code);
  await page.locator('input[name="displayName"]').fill("Nou Vingut");
  await page.locator('input[name="username"]').fill(username);
  await page.locator('button[type="submit"]').click();
  return username;
}

test("an invite link brings a signed-out newcomer in, until it is revoked", async ({ page, browser }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/invites");
  await page.getByRole("button", { name: "New invite" }).click();
  await page.getByRole("dialog").locator('input[name="note"]').fill("e2e");
  await page.getByRole("dialog").locator('input[name="maxUses"]').fill("2");
  await page.getByRole("button", { name: "Create invite" }).click();
  const code = (await page.getByTestId("invite-code").textContent()) ?? "";
  expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  await expect(page.getByRole("textbox", { name: "Invite link" })).toHaveValue(
    new RegExp(`/welcome\\?invite=${code}$`),
  );
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();

  const newcomer = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  const username = await join(newcomer, code);
  await newcomer.waitForURL((url) => url.pathname === "/");
  expect(await sql("select role from profiles where username = $1 and invite_code = $2", [username, code])).toEqual([
    { role: "member" },
  ]);

  await page.reload();
  const invite = page.getByRole("listitem").filter({ hasText: code });
  await expect(invite.getByRole("link", { name: `@${username}` })).toBeVisible();
  await expect(invite).toContainText("Used 1 of 2");
  await invite.getByRole("button", { name: "Revoke" }).click();
  await confirm(page, "Revoke");
  await expect(invite).toContainText("Revoked");

  const late = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  await join(late, code);
  await expect(late.getByText("This invite doesn't work", { exact: false })).toBeVisible();
  await newcomer.close();
  await late.close();
});

const photoStatus = async (from: Page, photo: string) => (await from.request.get(`/api/photos/${photo}/card`)).status();

test("private photos stay hidden from admins, and a report can hide a shirt", async ({ page, browser }) => {
  const admin = await signInAsAdmin(page);
  const ownerPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  const owner = await signInAsMember(ownerPage, "Nil Ferrer");
  const club = await addClub(`Sporting ${unique()}`);
  const kit = await addKit(club.id, 1993);
  const bytes = await sharp({ create: { width: 200, height: 260, channels: 3, background: "#cf2030" } })
    .png()
    .toBuffer();
  const [hidden, shown] = await Promise.all(
    ["private", "public"].map(async (visibility) => {
      const shirt = await addShirt(owner.id, kit, visibility);
      // A label is kept as it comes, without cutting anything out.
      const response = await ownerPage.request.post("/api/photos?kind=label", {
        headers: { "content-type": "image/png" },
        data: bytes,
      });
      const { data }: { data: { id: string } } = await response.json();
      await sql("update photos set shirt_id = $2 where id = $1", [data.id, shirt]);
      await sql(
        `insert into scans (user_id, photo_id, shirt_id, status, club_kept, season_kept, result)
         values ($1, $2, $3, 'done', true, false, $4)`,
        [
          owner.id,
          data.id,
          shirt,
          JSON.stringify({
            isShirt: true,
            teamName: `${club.name} ${visibility}`,
            season: 1993,
            check: { maker: "confirmed", sponsor: "conflict", season: "unknown" },
          }),
        ],
      );
      await sql(
        `insert into reports (reporter_id, target_type, target_id, reason, note)
         values ($1, 'shirt', $2, 'offensive', $3)`,
        [admin.id, shirt, `e2e ${visibility}`],
      );
      return { shirt, photo: data.id };
    }),
  );
  if (hidden === undefined || shown === undefined) {
    throw new Error("The shirts were not created");
  }

  expect(await photoStatus(ownerPage, hidden.photo)).toBe(200);
  expect(await photoStatus(page, shown.photo)).toBe(200);
  expect(await photoStatus(page, hidden.photo)).toBe(404);

  for (const path of [`/admin/catalogue/${kit}`, "/admin/scans", "/admin/reports"]) {
    await page.goto(path);
    await expect(page.locator(`img[src*="${shown.photo}"]`), path).toBeVisible();
    await expect(page.getByRole("img", { name: "Private photo" }).first(), path).toBeVisible();
    expect(await page.content(), path).not.toContain(hidden.photo);
  }

  // How good a reading was can be seen, but not whose it was when the shirt is private.
  await page.goto("/admin/scans");
  const reading = (text: string) => page.getByRole("listitem").filter({ hasText: `${club.name} ${text}` });
  await expect(reading("public")).toContainText(`@${owner.username}`);
  await expect(reading("private")).toContainText("Person with private data");
  await expect(reading("private")).not.toContainText(owner.username);
  await page.goto("/admin/reports");

  const report = page.getByRole("listitem").filter({ hasText: "e2e public" });
  await report.getByRole("button", { name: "Make private" }).click();
  await confirm(page, "Make private");
  await expect(report).toHaveCount(0);
  expect(await sql("select visibility from shirts where id = $1", [shown.shirt])).toEqual([{ visibility: "private" }]);
  expect(await photoStatus(page, shown.photo)).toBe(404);

  // The owner can still edit it, but not publish it again until an admin allows it.
  const visibility = () => sql("select visibility from shirts where id = $1", [shown.shirt]);
  const publish = "update shirts set visibility = 'public' where id = $1";
  await ownerPage.goto(`/shirt/${shown.shirt}/edit`);
  await expect(ownerPage.getByRole("combobox", { name: "Who can see it" })).toBeDisabled();
  await expect(ownerPage.getByText("The Penjador team made it private", { exact: false })).toBeVisible();
  const save = await actionOf(ownerPage, () => ownerPage.locator('form button[type="submit"]').click());
  const asPublic = (save.postData() ?? "").replace('"visibility":"private"', '"visibility":"public"');
  expect(asPublic).toContain('"visibility":"public"');
  expect(await replay(ownerPage, save, asPublic)).toContain('"ok":true');
  expect(await visibility()).toEqual([{ visibility: "private" }]);
  await expect(sql(publish, [shown.shirt])).rejects.toThrow(/check constraint/);
  await page.goto("/admin/reports?status=resolved");
  const resolved = page.getByRole("listitem").filter({ hasText: "e2e public" });
  await resolved.getByRole("button", { name: "Let it be public again" }).click();
  await expect(resolved.getByRole("button", { name: "Let it be public again" })).toHaveCount(0);
  expect(await visibility()).toEqual([{ visibility: "private" }]);
  expect(await replay(ownerPage, save, asPublic)).toContain('"ok":true');
  expect(await visibility()).toEqual([{ visibility: "public" }]);
  await page.goto("/admin/reports");
  const dismissed = page.getByRole("listitem").filter({ hasText: "e2e private" });
  await dismissed.getByRole("button", { name: "Dismiss" }).click();
  await expect(dismissed).toHaveCount(0);
  expect(await sql("select 1 from reports where reporter_id = $1 and resolved_at is null", [admin.id])).toHaveLength(0);
  await ownerPage.close();
});

// One after the other: suspending an admin revokes every unused admin invite, also the one the other test makes.
/** A generated shirt with no files behind it: what matters here is who sees it and what they decide. */
/** The list is alphabetical and has pages: the name puts it on the first one. */
async function addDrawing(): Promise<{ id: string; team: string }> {
  const [id, team] = [`e2e-${unique()}`, `0 Drawn ${unique()}`];
  await sql(
    `insert into drawings (id, team, season, kind, version, notes, sources)
     values ($1, $2, '1990', 'home', '0123456789abcdef', '{The collar is approximate}', '{https://example.com/shirt}')`,
    [id, team],
  );
  return { id, team };
}

const drawingRow = async (id: string) => {
  const [drawing] = await sql("select status, comment from drawings where id = $1", [id]);
  return drawing;
};

test("only a superadmin sees and decides on the generated shirts", async ({ page, browser }) => {
  const boss = await signInAsAdmin(page, "Superadmin Test");
  await sql("update profiles set role = 'superadmin' where user_id = $1", [boss.id]);
  const { id, team } = await addDrawing();

  await page.goto("/admin");
  await page
    .getByRole("link", { name: /Generated shirts/ })
    .first()
    .click();
  await page.getByRole("link", { name: new RegExp(team) }).click();
  await expect(page.getByRole("heading", { level: 1, name: team })).toBeVisible();
  await expect(page.getByText("The collar is approximate")).toBeVisible();

  // Changes need words.
  await page.getByRole("button", { name: "Ask for changes" }).click();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.getByLabel("What has to change?").fill("The crest is too small");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).not.toHaveURL(new RegExp(id));
  expect(await drawingRow(id)).toEqual({ status: "changes", comment: "The crest is too small" });

  await page.goto(`/admin/drawings/${id}`);
  await expect(page.getByText("The crest is too small")).toBeVisible();
  await page.getByRole("button", { name: "Undo the decision" }).click();
  await expect(page.getByText("To review")).toBeVisible();
  expect(await drawingRow(id)).toEqual({ status: "pending", comment: "" });
  const approve = await actionOf(page, () => page.getByRole("button", { name: "Approve both" }).click());
  await expect(page).not.toHaveURL(new RegExp(id));
  expect(await drawingRow(id)).toEqual({ status: "approved", comment: "" });

  // If the pictures changed since the page was opened, nothing is decided.
  await sql("update drawings set status = 'pending', version = 'fedcba9876543210' where id = $1", [id]);
  expect(await replay(page, approve)).toContain('"error":"outdated"');
  expect((await drawingRow(id))?.status).toBe("pending");
  await sql("update drawings set version = '0123456789abcdef' where id = $1", [id]);

  // `bun run studio push` leaves real ones in the dev database, with their files.
  const [real] = await sql<{ id: string; version: string; photo: string }>(
    `select id, version, (photos->0->>'name') || '-card.webp' as photo from drawings
     where id not like 'e2e-%' and status <> 'approved' and jsonb_array_length(photos) > 0 order by id limit 1`,
  );
  const files = real === undefined ? [] : [`${real.id}/${real.version}/photo.webp`, `${real.id}/real/${real.photo}`];
  for (const file of files) {
    expect((await page.request.get(`/api/drawings/${file}`)).status(), file).toBe(200);
  }

  const adminPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  await signInAsAdmin(adminPage);
  const memberPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  await signInAsMember(memberPage);
  const visitor = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  for (const other of [adminPage, memberPage, visitor]) {
    for (const path of ["/admin/drawings", `/admin/drawings/${id}`]) {
      expect((await other.goto(path))?.status(), path).toBe(404);
      await expect(other).not.toHaveTitle(/Generated/);
    }
    for (const file of files) {
      expect((await other.request.get(`/api/drawings/${file}`)).status(), file).toBe(404);
    }
    expect(await replay(other, approve)).toContain(`"error":"${other === visitor ? "signed_out" : "forbidden"}"`);
  }
  expect((await drawingRow(id))?.status).toBe("pending");

  // An admin does not hear of the page, and cannot touch who is above them.
  await adminPage.goto("/admin");
  await expect(adminPage.getByRole("link", { name: /Generated shirts/ })).toHaveCount(0);
  await adminPage.goto(`/admin/people/${boss.id}`);
  await expect(adminPage.getByRole("heading", { level: 1, name: "Superadmin Test" })).toBeVisible();
  await expect(adminPage.getByRole("button", { name: /Suspend|admin/ })).toHaveCount(0);
  await Promise.all([adminPage, memberPage, visitor].map((other) => other.close()));
});

test.describe("admin invites", () => {
  test.describe.configure({ mode: "serial" });

  test("the command line makes the first admin", async ({ page }) => {
    const output = execFileSync("bun", ["scripts/create-invite.ts", "e2e"], { env: process.env }).toString();
    const code = /[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(output)?.[0] ?? "";
    await join(page, code);
    await page.waitForURL((url) => url.pathname === "/");
    expect((await page.goto("/admin"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  });

  test("suspending locks the person out, and an admin cannot be left without one", async ({ page, browser }) => {
    const admin = await signInAsAdmin(page);
    const otherPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
    const other = await signInAsMember(otherPage, "Pau Soler");

    await page.goto(`/admin/people?q=${other.username}`);
    await page.getByRole("link", { name: "Pau Soler" }).click();
    await expect(page.getByText("@example.com")).toBeVisible();

    const role = await actionOf(page, async () => {
      await page.getByRole("button", { name: "Make admin" }).click();
      await confirm(page, "Make admin");
    });
    await expect(page.getByRole("button", { name: "Remove admin" })).toBeVisible();
    expect((await otherPage.goto("/admin"))?.status()).toBe(200);

    const kept = `E2E-${unique()}`;
    await sql("insert into invites (code, note, role, created_by) values ($1, 'e2e', 'member', $2)", [kept, other.id]);
    const suspend = await actionOf(page, async () => {
      await page.getByRole("button", { name: "Suspend", exact: true }).click();
      await confirm(page, "Suspend");
    });
    await expect(page.getByRole("button", { name: "Restore account" })).toBeVisible();
    // No way back in with an invite they kept.
    expect(await sql("select 1 from invites where code = $1 and revoked_at is not null", [kept])).toHaveLength(1);
    await otherPage.goto("/add");
    await expect(otherPage).toHaveURL(/\/suspended$/);
    await expect(otherPage.getByRole("link", { name: "Download CSV" })).toBeVisible();
    expect((await otherPage.request.get("/api/export")).status()).toBe(200);
    expect((await otherPage.request.post("/api/photos", { headers: { "content-type": "image/png" } })).status()).toBe(
      401,
    );
    expect((await otherPage.goto("/admin"))?.status()).toBe(404);

    // On one's own page there is nothing to press, and the actions refuse all the same.
    await page.goto(`/admin/people/${admin.id}`);
    await expect(page.getByText("This is you.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: /Suspend|admin/ })).toHaveCount(0);
    expect(await replay(page, suspend, (suspend.postData() ?? "").replace(other.id, admin.id))).toContain(
      '"error":"forbidden"',
    );
    expect(
      await replay(page, role, (role.postData() ?? "").replace(other.id, admin.id).replace('"admin"', '"member"')),
    ).toContain('"error":"forbidden"');
    expect(await sql("select role, suspended_at from profiles where user_id = $1", [admin.id])).toEqual([
      { role: "admin", suspended_at: null },
    ]);

    await page.goto(`/admin/people/${other.id}`);
    await page.getByRole("button", { name: "Restore account" }).click();
    await expect(page.getByRole("button", { name: "Suspend", exact: true })).toBeVisible();
    expect((await otherPage.goto("/add"))?.status()).toBe(200);
    await expect(otherPage).toHaveURL(/\/add$/);

    // Suspended again, they can still delete everything, and the log forgets their name.
    await sql("update profiles set suspended_at = now() where user_id = $1", [other.id]);
    await otherPage.goto("/suspended");
    await otherPage.getByRole("button", { name: "Delete account" }).click();
    await otherPage.locator('input[name="confirm"]').fill(other.username);
    await otherPage.getByRole("button", { name: "Delete for good" }).click();
    await otherPage.waitForURL((url) => url.pathname === "/");
    expect(await sql("select 1 from profiles where user_id = $1", [other.id])).toHaveLength(0);
    const entries = await sql<{ details: string }>(
      "select details::text from admin_log where target = $1 and admin_id = $2",
      [`user:${other.id}`, admin.id],
    );
    expect(entries.length).toBeGreaterThan(2);
    expect(entries.map(({ details }) => details).join()).not.toContain(other.username);
    await page.goto("/admin/log");
    await expect(page.getByText(`user:${other.id}`).first()).toBeVisible();
    await otherPage.close();
  });
});

test("what the studio approved by itself says so, and a person can take it back", async ({ page }) => {
  const boss = await signInAsAdmin(page, "Superadmin Automatic");
  await sql("update profiles set role = 'superadmin' where user_id = $1", [boss.id]);
  const [automatic, chosen] = [await addDrawing(), await addDrawing()];
  await sql(
    "update drawings set status = 'approved', is_automatic = true, automatic_version = version, decided_at = now() where id = $1",
    [automatic.id],
  );
  await sql("update drawings set status = 'approved', decided_by = $2, decided_at = now() where id = $1", [
    chosen.id,
    boss.id,
  ]);
  await page.goto("/admin/drawings?status=automatic");
  await expect(page.getByRole("link", { name: new RegExp(chosen.team) })).toHaveCount(0);
  await page.getByRole("link", { name: new RegExp(`${automatic.team}.*Approved automatically`) }).click();
  await page.getByRole("button", { name: "Undo the decision" }).click();
  await expect(page.getByText("To review")).toBeVisible();
  // What stops the studio from approving the same pictures again.
  expect(
    await sql("select status, is_automatic, automatic_version from drawings where id = $1", [automatic.id]),
  ).toEqual([{ status: "pending", is_automatic: false, automatic_version: "0123456789abcdef" }]);
});

test("Vercel keeps approved pictures for a week, and can be told to forget each one", async ({ request }) => {
  // `bun run studio push` leaves real ones in the dev database, with their files.
  const [real] = await sql<{ id: string; version: string }>(
    "select id, version from drawings where id not like 'e2e-%' and status = 'approved' order by id limit 1",
  );
  test.skip(real === undefined, "No approved picture in the dev database");
  const picture = await request.get(`/api/drawings/${real?.id}/${real?.version}/photo-card.webp`);
  expect(picture.status()).toBe(200);
  expect(picture.headers()).toMatchObject({
    "cache-control": "private, max-age=86400",
    "vercel-cdn-cache-control": "public, max-age=604800",
    "vercel-cache-tag": `drawing-${real?.id}`,
  });
});

test("an approved picture makes its shirts part of the catalogue, and changes nothing people said", async () => {
  const club = await addClub(`Drawn ${unique()}`);
  const [has, goes] = await Promise.all([addKit(club.id, 1991), addKit(club.id, 1992)]);
  await sql("update kits set maker = 'Kelme' where id = $1", [has]);
  await sql("update kits set status = 'merged', merged_into = $2 where id = $1", [goes, has]);
  const { id } = await addDrawing();
  const kits = () =>
    sql(
      `select season_start as start, season_end as "end", maker, sponsor, colors, pattern, status from kits
       where club_id = $1 and status <> 'merged' order by season_start`,
      [club.id],
    );
  await sql(
    `update drawings set club_id = $2, season = '1990-93', first_year = 1990, last_year = 1992, maker = 'Puma',
       sponsor = 'Acme', colors = '{red,white}', pattern = 'stripes' where id = $1`,
    [id, club.id],
  );
  expect(await kits()).toHaveLength(1);
  await sql("update drawings set status = 'approved', decided_at = now() where id = $1", [id]);
  const drawn = { sponsor: "Acme", colors: ["red", "white"], pattern: "stripes" };
  expect(await kits()).toEqual([
    { start: 1990, end: 1991, maker: "Puma", ...drawn, status: "approved" },
    { start: 1991, end: 1992, maker: "Kelme", ...drawn, status: "pending" },
  ]);
});

test("a shirt nobody has drawn is asked for in the queue, and its owner hears when it is ready", async ({
  page,
  browser,
}) => {
  const boss = await signInAsAdmin(page, "Superadmin Queue");
  await sql("update profiles set role = 'superadmin' where user_id = $1", [boss.id]);
  const ownerPage = await browser.newPage({ locale: "en-GB", extraHTTPHeaders: network() });
  const owner = await signInAsMember(ownerPage);
  const club = await addClub(`Queued ${unique()}`);
  const kitId = await addKit(club.id, 1990);
  await addShirt(owner.id, kitId);
  // Several goalkeeper shirts can share a season, so they are never drawn.
  await addShirt(owner.id, await addKit(club.id, 1990, "goalkeeper"));

  await page.goto("/admin/drawings");
  await page.getByRole("link", { name: "Queue" }).click();
  const row = page.getByRole("row", { name: new RegExp(club.name) });
  await expect(row).toHaveCount(1);
  await row.getByRole("checkbox").click();
  const choose = await actionOf(page, () => page.getByRole("button", { name: "Next batch" }).click());
  await expect(row).toHaveCount(0);
  await page.goto("/admin/drawings/queue?show=next");
  await expect(row).toBeVisible();
  expect(await sql("select decision from drawing_requests where kit_id = $1", [kitId])).toEqual([{ decision: "next" }]);
  expect(await replay(ownerPage, choose)).toContain('"error":"forbidden"');
  expect((await ownerPage.goto("/admin/drawings/queue"))?.status()).toBe(404);

  // Once pushed it leaves the queue, but only what is approved is shown.
  const { id } = await addDrawing();
  await sql("update drawings set club_id = $2, first_year = 1990, last_year = 1991 where id = $1", [id, club.id]);
  await page.reload();
  await expect(row).toHaveCount(0);
  const picture = ownerPage.locator(`main img[src^="/api/drawings/${id}/"]`);
  await ownerPage.goto(`/clubs/${club.slug}`);
  await expect(ownerPage.getByRole("heading", { level: 1 })).toContainText(club.name);
  await expect(picture).toHaveCount(0);
  await sql("update drawings set status = 'approved', decided_at = now() where id = $1", [id]);
  await ownerPage.reload();
  // In the entry of the catalogue, and in the shirt without a photo.
  await expect(picture).toHaveCount(2);
  await ownerPage.goto("/activity");
  await expect(ownerPage.getByText(/illustration of a shirt of yours is ready/)).toHaveCount(1);
  await ownerPage.close();
});

test("everybody can open an approved picture, and nothing else of the studio", async ({ request }) => {
  const [real] = await sql<{ id: string; version: string; status: string; photo: string }>(
    `select id, version, status, (photos->0->>'name') || '-card.webp' as photo from drawings
     where id not like 'e2e-%' and jsonb_array_length(photos) > 0 order by id desc limit 1`,
  );
  test.skip(real === undefined, "This database has no pictures of the studio");
  if (real === undefined) {
    return;
  }
  const status = async (file: string) => (await request.get(`/api/drawings/${real.id}/${file}`)).status();
  try {
    await sql("update drawings set status = 'approved' where id = $1", [real.id]);
    expect(await status(`${real.version}/photo-card.webp`)).toBe(200);
    expect(await status(`${real.version}/3d.webp`)).toBe(404);
    expect(await status(`real/${real.photo}`)).toBe(404);
  } finally {
    await sql("update drawings set status = $2 where id = $1", [real.id, real.status]);
  }
});
