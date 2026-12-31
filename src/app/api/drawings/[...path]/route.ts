import { isDrawingFile, publicPicture } from "@/lib/drawing";
import { getFile } from "@/server/bucket";
import { queryOne } from "@/server/db";
import { getViewer } from "@/server/session";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const notFound = () => new Response(null, { status: 404 });

/** Whether it is the approved picture of a shirt, in the technique the app shows. */
async function isPublic(path: string): Promise<boolean> {
  const picture = publicPicture(path);
  return (
    picture !== null &&
    (await queryOne("select 1 from drawings where id = $1 and version = $2 and status = 'approved'", [
      picture.id,
      picture.version,
    ])) !== null
  );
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
  const isForAll = await isPublic(path);
  if (!isForAll && (await getViewer())?.isSuperadmin !== true) {
    return notFound();
  }
  const stored = await getFile(`drawings/${path}`);
  if (stored === null) {
    return notFound();
  }
  return new Response(stored.body, {
    headers: {
      "content-type": TYPES[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
      // A path always has the same bytes: a new picture is a new version. What can change is the approval, so shared
      // caches only keep a picture for an hour.
      "cache-control": isForAll ? "public, max-age=86400, s-maxage=3600" : "private, max-age=86400",
    },
  });
}
