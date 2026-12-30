import "server-only";
import { normalize } from "@/lib/normalize";
import { queryOne } from "../db";
import { plain } from "../text";
import { refuse } from "./guard";
import type { Change } from "./guard";
import { paged } from "./paging";

export const PEOPLE_FILTERS = ["all", "admins", "suspended"] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number];

export type PersonSummary = {
  id: string;
  username: string;
  displayName: string;
  role: "member" | "admin" | "superadmin";
  isSuspended: boolean;
  shirts: number;
  createdAt: Date;
};

const SUMMARY = `p.user_id as id, p.username, p.display_name as "displayName", p.role,
  p.suspended_at is not null as "isSuspended", p.created_at as "createdAt",
  (select count(*)::int from shirts where owner_id = p.user_id) as shirts`;

/** Emails are not listed, only searched when typed whole. */
export async function listPeople(filters: { q: string; filter: PeopleFilter; page: number }) {
  const text = filters.q.toLowerCase().replace(/^@/, "");
  return paged<PersonSummary>(
    `select ${SUMMARY} from profiles p
     where ($1 = '' or strpos(p.username, $1) > 0 or strpos(lower(p.display_name), $1) > 0
         or strpos(${plain("p.display_name")}, $2) > 0
         or exists (select 1 from neon_auth."user" u where u.id = p.user_id and lower(u.email) = $1))
       and ($3 = 'all' or ($3 = 'admins' and p.role <> 'member') or ($3 = 'suspended' and p.suspended_at is not null))
     order by p.created_at desc, p.user_id`,
    [text, normalize(text) === "" ? text : normalize(text), filters.filter],
    filters.page,
  );
}

export type PersonDetail = PersonSummary & {
  email: string;
  bio: string;
  visibility: "public" | "private";
  suspendedAt: Date | null;
  inviteCode: string | null;
  owned: number;
  wishlist: number;
  privateShirts: number;
  followers: number;
  following: number;
  lists: number;
  scans: number;
  costUsd: number;
  openReports: number;
};

export async function getPerson(id: string): Promise<PersonDetail | null> {
  return queryOne<PersonDetail>(
    `select ${SUMMARY}, u.email, p.bio, p.visibility, p.suspended_at as "suspendedAt", p.invite_code as "inviteCode",
       (select count(*)::int from shirts where owner_id = p.user_id and state = 'owned') as owned,
       (select count(*)::int from shirts where owner_id = p.user_id and state = 'wishlist') as wishlist,
       (select count(*)::int from shirts where owner_id = p.user_id and visibility = 'private') as "privateShirts",
       (select count(*)::int from follows where followed_id = p.user_id) as followers,
       (select count(*)::int from follows where follower_id = p.user_id) as following,
       (select count(*)::int from lists where owner_id = p.user_id) as lists,
       (select count(*)::int from scans where user_id = p.user_id and status <> 'refunded') as scans,
       (select coalesce(sum(cost_usd), 0)::float8 from scans where user_id = p.user_id) as "costUsd",
       (select count(*)::int from reports r where r.resolved_at is null and (
          (r.target_type = 'profile' and r.target_id = p.user_id::text)
          or (r.target_type = 'shirt' and r.target_id in (select id::text from shirts where owner_id = p.user_id))
          or (r.target_type = 'list' and r.target_id in (select id::text from lists where owner_id = p.user_id))
       )) as "openReports"
     from profiles p join neon_auth."user" u on u.id = p.user_id
     where p.user_id = $1`,
    [id],
  );
}

/**
 * The person an admin is about to suspend or change the role of. Changes of this sort run one at a time, and whoever
 * makes one must still be an active admin then. Since they cannot choose themselves, one admin always remains. A
 * superadmin is made and unmade from the command line only: scripts/set-superadmin.ts.
 */
async function lockOther({ db, admin }: Change, userId: string) {
  await db.query("select pg_advisory_xact_lock(hashtext('admins'))");
  const acting = await db.query(
    "select 1 from profiles where user_id = $1 and role <> 'member' and suspended_at is null",
    [admin.id],
  );
  if (acting.rowCount !== 1 || userId === admin.id) {
    refuse("forbidden");
  }
  const { rows } = await db.query<{ username: string; role: string; is_suspended: boolean }>(
    "select username, role, suspended_at is not null as is_suspended from profiles where user_id = $1 for update",
    [userId],
  );
  const [person] = rows;
  if (person?.role === "superadmin") {
    refuse("forbidden");
  }
  return person ?? refuse("not_found");
}

/**
 * Someone who stops being an admin, or is locked out, could come back with another email and an invite they kept:
 * one they made, or any that makes an admin, since admins see them all.
 */
async function revokeKnownInvites({ db }: Change, userId: string): Promise<void> {
  await db.query(
    `update invites set revoked_at = now()
     where revoked_at is null and uses < max_uses and (created_by = $1 or role = 'admin')`,
    [userId],
  );
}

export async function changeSuspension(change: Change, userId: string, isSuspended: boolean): Promise<void> {
  const person = await lockOther(change, userId);
  if (person.is_suspended === isSuspended) {
    return;
  }
  await change.db.query("update profiles set suspended_at = case when $2 then now() end where user_id = $1", [
    userId,
    isSuspended,
  ]);
  if (isSuspended && person.role === "admin") {
    await revokeKnownInvites(change, userId);
  }
  await change.log(isSuspended ? "user_suspend" : "user_restore", `user:${userId}`, { label: `@${person.username}` });
}

export async function changeRole(change: Change, userId: string, role: "member" | "admin"): Promise<void> {
  const person = await lockOther(change, userId);
  if (person.role === role) {
    return;
  }
  await change.db.query("update profiles set role = $2 where user_id = $1", [userId, role]);
  if (role === "member") {
    await revokeKnownInvites(change, userId);
  }
  await change.log("user_role", `user:${userId}`, { label: `@${person.username}`, role });
}
