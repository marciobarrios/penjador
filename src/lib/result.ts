export const errorCodes = [
  "signed_out",
  "forbidden",
  "invalid",
  "not_found",
  "duplicate",
  "in_use",
  "outdated",
  "bad_code",
  "too_many_attempts",
  "invite_invalid",
  "username_taken",
  "photo_type",
  "photo_too_large",
  "too_many_photos",
  "scan_day_limit",
  "scan_month_limit",
  "scan_busy",
  "scan_no_credit",
  "scan_failed",
  "unexpected",
] as const;
export type ErrorCode = (typeof errorCodes)[number];

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: ErrorCode };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const done: Result = { ok: true, data: null };
export const fail = (error: ErrorCode): { ok: false; error: ErrorCode } => ({ ok: false, error });
