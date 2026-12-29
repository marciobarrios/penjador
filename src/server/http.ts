import "server-only";
import { fail } from "@/lib/result";
import type { ErrorCode } from "@/lib/result";
import { getAccount, getViewer } from "./session";
import type { Account, Viewer } from "./session";

export const failure = (error: ErrorCode, status: number) => Response.json(fail(error), { status });

async function withPerson<Person>(
  find: () => Promise<Person | null>,
  work: (person: Person) => Promise<Response>,
): Promise<Response> {
  try {
    const person = await find();
    return person === null ? failure("signed_out", 401) : await work(person);
  } catch (error) {
    console.error(error);
    return failure("unexpected", 500);
  }
}

/** Runs a route handler for a signed-in member. */
export const withViewer = (work: (viewer: Viewer) => Promise<Response>) => withPerson(getViewer, work);

/** The same, also for someone suspended. */
export const withAccount = (work: (account: Account) => Promise<Response>) => withPerson(getAccount, work);
