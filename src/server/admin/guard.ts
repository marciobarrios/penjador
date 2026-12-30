import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { z } from "zod";
import type { LogAction, LogDetails } from "@/lib/admin-log";
import { fail, ok } from "@/lib/result";
import type { ErrorCode, Result } from "@/lib/result";
import type en from "../../../messages/en/admin.json";
import { transaction } from "../db";
import type { Db } from "../db";
import { getViewer } from "../session";
import type { Viewer } from "../session";

export type Change = {
  db: Db;
  admin: Viewer;
  log: (action: LogAction, target: string, details: LogDetails) => Promise<void>;
};

class Refusal extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

/** Stops a change and rolls back what it had written. */
export function refuse(code: ErrorCode): never {
  throw new Refusal(code);
}

const isUniqueViolation = (error: unknown) => error instanceof Error && "code" in error && error.code === "23505";

type Work<Schema extends z.ZodType, T> = (data: z.output<Schema>, change: Change) => Promise<T>;

async function guarded<Schema extends z.ZodType, T>(
  isAllowed: (viewer: Viewer) => boolean,
  schema: Schema,
  input: unknown,
  work: Work<Schema, T>,
): Promise<Result<T>> {
  const admin = await getViewer();
  if (admin === null) {
    return fail("signed_out");
  }
  if (!isAllowed(admin)) {
    return fail("forbidden");
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("invalid");
  }
  try {
    const data = await transaction((db) =>
      work(parsed.data, {
        db,
        admin,
        log: async (action, target, details) => {
          await db.query("insert into admin_log (admin_id, action, target, details) values ($1, $2, $3, $4)", [
            admin.id,
            action,
            target,
            JSON.stringify(details),
          ]);
        },
      }),
    );
    return ok(data);
  } catch (error) {
    if (error instanceof Refusal) {
      return fail(error.code);
    }
    if (isUniqueViolation(error)) {
      return fail("duplicate");
    }
    throw error;
  }
}

/**
 * What every admin action goes through: it checks again that the viewer is an admin, parses the input, and runs
 * the change and its line in the log in one transaction.
 */
export async function adminAction<Schema extends z.ZodType, T>(
  schema: Schema,
  input: unknown,
  work: Work<Schema, T>,
): Promise<Result<T>> {
  return guarded((viewer) => viewer.isAdmin, schema, input, work);
}

/** The same for what only a superadmin decides. */
export async function superadminAction<Schema extends z.ZodType, T>(
  schema: Schema,
  input: unknown,
  work: Work<Schema, T>,
): Promise<Result<T>> {
  return guarded((viewer) => viewer.isSuperadmin, schema, input, work);
}

/** The page's title. Nobody else gets it: a title would tell them the page exists. */
export async function adminMetadata(page: Exclude<keyof typeof en.nav, "groups">): Promise<Metadata> {
  const viewer = await getViewer();
  if (viewer?.isAdmin !== true || (page === "drawings" && !viewer.isSuperadmin)) {
    return {};
  }
  return { title: (await getTranslations("admin.nav"))(page) };
}
