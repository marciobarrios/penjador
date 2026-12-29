import { z } from "zod";
import { ok } from "@/lib/result";
import { addCutout } from "@/server/add-cutout";
import { queryOne } from "@/server/db";
import { failure, withViewer } from "@/server/http";

// Loading the two background models takes most of the first request, and photos wait for their turn.
export const maxDuration = 120;

const bodySchema = z.object({ photoId: z.uuid() });

/** Cuts the shirt out of a photo that was just uploaded. Answers null when the photo looks better whole. */
export const POST = (request: Request) =>
  withViewer(async (viewer) => {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return failure("invalid", 400);
    }
    const { photoId } = body.data;
    // Once for each photo, right after the upload, so nobody can keep the server busy with one.
    const photo = await queryOne(
      `update photos set cutout_tried_at = now() where id = $1 and owner_id = $2 and cutout_tried_at is null
         and created_at > now() - interval '10 minutes' returning id`,
      [photoId, viewer.id],
    );
    return photo === null ? failure("not_found", 404) : Response.json(ok(await addCutout(viewer.id, photoId)));
  });
