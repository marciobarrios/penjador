import "server-only";
import { paged } from "./paging";

export type InviteState = "open" | "used" | "expired" | "revoked";

export type Invite = {
  code: string;
  note: string;
  role: "member" | "admin";
  uses: number;
  maxUses: number;
  expiresAt: Date | null;
  createdAt: Date;
  createdBy: string | null;
  state: InviteState;
  usedBy: Array<{ id: string; username: string }>;
};

export async function listInvites(page: number) {
  return paged<Invite>(
    `select i.code, i.note, i.role, i.uses, i.max_uses as "maxUses", i.expires_at as "expiresAt",
       i.created_at as "createdAt", p.username as "createdBy",
       case when i.revoked_at is not null then 'revoked'
         when i.uses >= i.max_uses then 'used'
         when i.expires_at <= now() then 'expired'
         else 'open' end as state,
       (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'username', m.username) order by m.created_at), '[]')
        from profiles m where m.invite_code = i.code) as "usedBy"
     from invites i left join profiles p on p.user_id = i.created_by
     order by i.created_at desc, i.code`,
    [],
    page,
  );
}
