import { PHOTO_KINDS } from "@/lib/domain";
import { ok } from "@/lib/result";
import { failure, withViewer } from "@/server/http";
import { deleteForgottenPhotos, storePhoto } from "@/server/photos";

/** Vercel stops bodies over 4.5 MB. The browser shrinks photos long before that. */
const MAX_BYTES = 4 * 1024 * 1024;

/** Receives the bytes of one photo. */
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
    try {
      const photo = await storePhoto(viewer.id, bytes, kind);
      return photo === null ? failure("too_many_photos", 429) : Response.json(ok(photo));
    } catch (error) {
      if (error instanceof Error && /unsupported image|corrupt|Input buffer|pixel limit/i.test(error.message)) {
        return failure("photo_type", 415);
      }
      throw error;
    }
  });
