import { drawingTag, isDrawingFile, publicPicture } from "@/lib/drawing";
import { getFile } from "@/server/bucket";
import { queryOne } from "@/server/db";
import { getViewer } from "@/server/session";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const notFound = () => new Response(null, { status: 404 });

/** The shirt it is the approved picture of, in the technique the app shows. Null when not everybody may see it. */
async function approvedShirt(path: string): Promise<string | null> {
  const picture = publicPicture(path);
  const approved =
    picture === null
      ? null
      : await queryOne<{ id: string }>(
          "select id from drawings where id = $1 and version = $2 and status = 'approved'",
          [picture.id, picture.version],
        );
  return approved?.id ?? null;
}

/**
 * The pictures of the shirt studio. Everybody sees the approved ones. The rest, and the photos of the real shirts,
 * which are not ours, are only for superadmins.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/drawings/[...path]">) {
  const path = (await params).path.join("/");
  if (!isDrawingFile(path)) {
    return notFound();
  }
  const shirt = await approvedShirt(path);
  if (shirt === null && (await getViewer())?.isSuperadmin !== true) {
    return notFound();
  }
  const stored = await getFile(`drawings/${path}`);
  if (stored === null) {
    return notFound();
  }
  const headers = new Headers({
    "content-type": TYPES[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream",
    "x-content-type-options": "nosniff",
    "cache-control": "private, max-age=86400",
  });
  // A path always has the same bytes: a new picture is a new version. What can change is the approval, so only
  // Vercel's own cache, which is told to forget a picture when that happens, keeps it longer than a browser.
  if (shirt !== null) {
    headers.set("vercel-cdn-cache-control", "public, max-age=604800");
    headers.set("vercel-cache-tag", drawingTag(shirt));
  }
  return new Response(stored.body, { headers });
}
