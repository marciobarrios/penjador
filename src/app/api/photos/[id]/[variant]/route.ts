import { z } from "zod";
import { getViewer } from "@/server/session";
import { ownerTag, photoForViewer, shirtTag } from "@/server/photos";
import { getPhoto, VARIANTS } from "@/server/storage";

const notFound = () => new Response(null, { status: 404 });

export async function GET(_request: Request, { params }: RouteContext<"/api/photos/[id]/[variant]">) {
  const { id, variant: name } = await params;
  const variant = VARIANTS.find((known) => known === name);
  if (variant === undefined || !z.uuid().safeParse(id).success) {
    return notFound();
  }
  const photo = await photoForViewer(id);
  if (photo === null || (variant.startsWith("cutout") && !photo.has_cutout)) {
    return notFound();
  }
  if (!photo.is_public) {
    const viewer = await getViewer();
    if (viewer === null || (viewer.id !== photo.owner_id && !viewer.isAdmin)) {
      return notFound();
    }
  }
  const stored = await getPhoto(photo.owner_id, id, variant);
  if (stored === null) {
    return notFound();
  }
  const headers = new Headers({ "content-type": "image/webp", "x-content-type-options": "nosniff" });
  // The bytes of a photo never change, but who may see it does: browsers keep it for a while, and only
  // Vercel's own cache, which can be told to forget it, keeps it longer.
  headers.set("cache-control", "private, max-age=3600");
  if (photo.is_public) {
    headers.set("vercel-cdn-cache-control", "public, max-age=604800");
    headers.set("vercel-cache-tag", [ownerTag(photo.owner_id), shirtTag(photo.shirt_id ?? "")].join(","));
  }
  return new Response(stored.body, { headers });
}
