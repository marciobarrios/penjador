import type { REPORT_REASONS, ReportTarget } from "./domain";

export type ReportReason = (typeof REPORT_REASONS)[number];

/** What can be wrong with each thing. */
export const REASONS_FOR: Record<ReportTarget, ReadonlyArray<ReportReason>> = {
  shirt: ["wrong_data", "offensive", "not_theirs", "other"],
  profile: ["offensive", "not_theirs", "other"],
  list: ["offensive", "other"],
  kit: ["wrong_data"],
};
