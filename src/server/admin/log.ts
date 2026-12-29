import "server-only";
import type { LogAction, LogDetails } from "@/lib/admin-log";
import { paged } from "./paging";

export type LogEntry = {
  id: number;
  action: LogAction;
  target: string;
  details: LogDetails;
  admin: string | null;
  createdAt: Date;
};

export async function listLog(page: number) {
  return paged<LogEntry>(
    `select l.id, l.action, l.target, l.details, p.username as admin, l.created_at as "createdAt"
     from admin_log l left join profiles p on p.user_id = l.admin_id
     order by l.created_at desc, l.id desc`,
    [],
    page,
  );
}
