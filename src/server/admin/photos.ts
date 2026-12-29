import "server-only";

/**
 * A photo as an admin list shows it. It follows `photoForViewer`: admins see public photos and their own, never
 * somebody else's private one. Of those, not even the id leaves the server.
 */
export type AdminPhoto = { id: string; isCutout: boolean } | "private" | null;

/** A column for queries that name the photo `ph`, its owner `op` and its shirt `s`. `viewer` is a parameter. */
export const photoColumn = (viewer: string) => `case
    when ph.id is null then null
    when ph.owner_id = ${viewer}
      or (s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null)
      then jsonb_build_object('id', ph.id, 'isCutout', ph.use_cutout)
    else to_jsonb('private'::text)
  end as photo`;

/** The first photo of a shirt, as lists show it. */
export const FIRST_PHOTO = `select * from photos where shirt_id = s.id
  order by array_position(array['front', 'back', 'detail', 'label'], kind), created_at limit 1`;
