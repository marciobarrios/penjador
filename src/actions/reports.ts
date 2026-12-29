"use server";

import { z } from "zod";
import { REPORT_REASONS, REPORT_TARGETS } from "@/lib/domain";
import type { ReportTarget } from "@/lib/domain";
import { REASONS_FOR } from "@/lib/report";
import { done, fail } from "@/lib/result";
import type { Result } from "@/lib/result";
import { fileReport } from "@/server/reports";
import { getViewer } from "@/server/session";

const reportSchema = z
  .object({
    type: z.enum(REPORT_TARGETS),
    id: z.string().max(40),
    reason: z.enum(REPORT_REASONS),
    note: z.string().trim().max(500),
  })
  .refine(({ type, id }) => (type === "kit" ? /^\d{1,9}$/.test(id) : z.uuid().safeParse(id).success))
  .refine(({ type, reason }) => REASONS_FOR[type].includes(reason));

export async function sendReport(input: {
  type: ReportTarget;
  id: string;
  reason: string;
  note: string;
}): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    return fail("invalid");
  }
  const outcome = await fileReport(viewer.id, parsed.data);
  if (outcome === "not_found") {
    return fail("not_found");
  }
  return outcome === "too_many" ? fail("too_many_attempts") : done;
}
