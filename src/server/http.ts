import "server-only";
import { fail } from "@/lib/result";
import type { ErrorCode } from "@/lib/result";
import { getSession } from "./session";
import type { Viewer } from "./session";

export const failure = (error: ErrorCode, status: number) => Response.json(fail(error), { status });

/** Runs a route handler for a signed-in member. */
export async function withViewer(work: (viewer: Viewer) => Promise<Response>): Promise<Response> {
  try {
    const session = await getSession();
    return session.status === "member" ? await work(session.viewer) : failure("signed_out", 401);
  } catch (error) {
    console.error(error);
    return failure("unexpected", 500);
  }
}
