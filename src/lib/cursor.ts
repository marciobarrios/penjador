/** Where a page of shirts ends: when the last one was added, as the database writes it, and its id. */
export type Cursor = { at: string; id: string };

const SHAPE =
  /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d{1,6})?[+-]\d\d(?::\d\d)?)~([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export const encodeCursor = ({ at, id }: Cursor) => btoa(`${at}~${id}`).replaceAll("+", "-").replaceAll("/", "_");

/** Null for anything this app did not write. */
export function decodeCursor(text: string): Cursor | null {
  let plain: string;
  try {
    plain = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    return null;
  }
  const match = SHAPE.exec(plain);
  const [, at, id] = match ?? [];
  return at === undefined || id === undefined || Number.isNaN(Date.parse(at.slice(0, 19))) ? null : { at, id };
}
