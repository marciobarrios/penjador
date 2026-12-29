import { z } from "zod";
import { ok } from "@/lib/result";
import { queryOne } from "@/server/db";
import { failure, withViewer } from "@/server/http";
import { readPhoto, toSuggestion } from "@/server/identify";
import { failScan, finishScan, takeScan } from "@/server/scans";
import { getPhoto } from "@/server/storage";

export const maxDuration = 60;

const bodySchema = z.object({ photoId: z.uuid() });

/** Reads a photo that was uploaded before and suggests which shirt it is. */
export const POST = (request: Request) =>
  withViewer(async (viewer) => {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return failure("invalid", 400);
    }
    const { photoId } = body.data;
    const isOwn = await queryOne("select 1 from photos where id = $1 and owner_id = $2", [photoId, viewer.id]);
    const stored = isOwn === null ? null : await getPhoto(viewer.id, photoId, "full");
    if (stored === null) {
      return failure("not_found", 404);
    }
    const photo = new Uint8Array(await stored.arrayBuffer());

    const taken = await takeScan(viewer.id, photoId);
    if (!taken.ok) {
      return failure(taken.error, 429);
    }
    const started = Date.now();
    try {
      const { reading, usage } = await readPhoto(photo);
      const suggestion = await toSuggestion(reading);
      await finishScan(taken.id, usage, Date.now() - started, suggestion);
      return Response.json(ok({ scanId: taken.id, suggestion }));
    } catch (error) {
      console.error("Scan failed", error);
      const status = error instanceof Error && "statusCode" in error ? Number(error.statusCode) : 0;
      // A timeout, or an answer that makes no sense, has no status and may have been charged.
      const isCharged = status === 0 || status === 408 || status === 504;
      await failScan(taken.id, isCharged);
      if (status === 429) {
        return failure("scan_busy", 503);
      }
      return status === 402 ? failure("scan_no_credit", 503) : failure("scan_failed", 502);
    }
  });
