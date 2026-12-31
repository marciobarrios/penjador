import type { KitKind } from "./domain";

/** Every kind of change an admin makes. `messages/<locale>/admin.json` names each one under `log.actions`. */
export const LOG_ACTIONS = [
  "kit_update",
  "kit_approve",
  "kit_merge",
  "club_create",
  "club_update",
  "period_create",
  "period_update",
  "period_delete",
  "user_suspend",
  "user_restore",
  "user_role",
  "invite_create",
  "invite_revoke",
  "report_resolve",
  "drawing_approved",
  "drawing_changes",
  "drawing_pending",
  "request_next",
  "request_never",
  "request_open",
] as const;
export type LogAction = (typeof LOG_ACTIONS)[number];

/** What a line in the log says about its change. `label` names the target as it was then. */
export type LogDetails = {
  /** Gone once the person it named deletes their account. */
  label?: string;
  kind?: KitKind;
  /** The entry a merged one points to now. */
  into?: string;
  intoLabel?: string;
  role?: "member" | "admin" | "superadmin";
  resolution?: "dismiss" | "done" | "hide" | "suspend" | "allow";
  /** What a resolved report was about. */
  about?: string;
  period?: number;
};
