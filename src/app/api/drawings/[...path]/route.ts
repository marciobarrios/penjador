import { isDrawingFile } from "@/lib/drawing";
import { getFile } from "@/server/bucket";
import { getViewer } from "@/server/session";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const notFound = () => new Response(null, { status: 404 });

/** The pictures of the shirt studio and the photos of the real shirts, which are not ours: never for anybody else. */
export async function GET(_request: Request, { params }: RouteContext<"/api/drawings/[...path]">) {
  const viewer = await getViewer();
  if (viewer?.isSuperadmin !== true) {
    return notFound();
  }
  const path = (await params).path.join("/");
  const stored = isDrawingFile(path) ? await getFile(`drawings/${path}`) : null;
  if (stored === null) {
    return notFound();
  }
  return new Response(stored.body, {
    headers: {
      "content-type": TYPES[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
      // A path always has the same bytes: a new picture is a new version.
      "cache-control": "private, max-age=86400",
    },
  });
}
