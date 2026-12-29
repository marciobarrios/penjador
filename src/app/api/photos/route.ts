import { PHOTO_KINDS } from "@/lib/domain";
import { ok } from "@/lib/result";
import { queryOne } from "@/server/db";
import { failure, withViewer } from "@/server/http";
import { deleteForgottenPhotos, storePhoto } from "@/server/photos";

// Loading the two background models takes most of the first request.
export const maxDuration = 60;

/** Vercel stops bodies over 4.5 MB. The browser shrinks photos long before that. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Photos that wait for a shirt. Enough for one shirt with every angle, not for using this as a hard disk. */
const MAX_WAITING = 40;

/** Receives the bytes of one photo and cuts the shirt out of it. */
export const POST = (request: Request) =>
  withViewer(async (viewer) => {
    if (!/^image\/(?:jpeg|png|webp)$/.test(request.headers.get("content-type") ?? "")) {
      return failure("photo_type", 415);
    }
    const kind = PHOTO_KINDS.find((name) => name === new URL(request.url).searchParams.get("kind")) ?? "front";
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
      return failure("photo_too_large", 413);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
      return failure("photo_too_large", 413);
    }
    await deleteForgottenPhotos(viewer.id);
    const waiting = await queryOne<{ count: number }>(
      "select count(*)::int as count from photos where owner_id = $1 and shirt_id is null",
      [viewer.id],
    );
    if ((waiting?.count ?? 0) >= MAX_WAITING) {
      return failure("too_many_attempts", 429);
    }
    try {
      return Response.json(ok(await storePhoto(viewer.id, bytes, kind)));
    } catch (error) {
      if (error instanceof Error && /unsupported image|corrupt|Input buffer|pixel limit/i.test(error.message)) {
        return failure("photo_type", 415);
      }
      throw error;
    }
  });
