import "server-only";
import { toColors, toPattern } from "@/lib/domain";
import type { Condition, KitKind, PhotoKind, ShirtState, Version, Visibility } from "@/lib/domain";
import type { KitDrawing } from "@/lib/drawing";
import type { ShirtCard, ShirtDetail } from "@/lib/shirt";
import { query, queryOne } from "./db";
import { publicProfile } from "./visibility";

/** Shirts the viewer in parameter $1 may see, for queries that name the tables `s` (shirts) and `p` (owner). */
export const VISIBLE_SHIRT = `(s.owner_id = $1
  or (s.visibility = 'public' and p.visibility = 'public' and p.suspended_at is null))`;

/** The approved picture of a kit `k`, for queries that show it. The others are only for superadmins. */
export const KIT_DRAWING = `(select jsonb_build_object('id', kd.id, 'version', kd.version) from kit_drawings kd
  where kd.kit_id = k.id and kd.status = 'approved') as drawing`;

/** Columns and joins that `toCard` reads. $1 is the viewer's id, or null for visitors. */
export const CARD_COLUMNS = `s.id, s.state, s.visibility, s.player, s.number,
  c.name as club_name, c.slug as club_slug, c.country as club_country,
  k.slug as kit_slug, k.season_start, k.season_end, k.kind, k.maker, k.sponsor, k.colors, k.pattern, ${KIT_DRAWING},
  p.username, p.display_name, f.photo,
  (select count(*)::int from likes l join profiles lp on lp.user_id = l.user_id
    where l.shirt_id = s.id and (l.user_id = $1 or ${publicProfile("lp")})) as likes,
  exists (select 1 from likes l where l.shirt_id = s.id and l.user_id = $1) as liked`;
export const CARD_JOINS = `join profiles p on p.user_id = s.owner_id
  join kits k on k.id = s.kit_id
  join clubs c on c.id = k.club_id
  left join lateral (
    select jsonb_build_object('id', ph.id, 'isCutout', ph.use_cutout,
      'width', case when ph.use_cutout then ph.cutout_width else ph.width end,
      'height', case when ph.use_cutout then ph.cutout_height else ph.height end) as photo
    from photos ph where ph.shirt_id = s.id
    order by array_position(array['front', 'back', 'detail', 'label'], ph.kind), ph.created_at limit 1
  ) f on true`;

export type CardRow = {
  id: string;
  state: ShirtState;
  visibility: Visibility;
  player: string | null;
  number: string | null;
  club_name: string;
  club_slug: string;
  club_country: string | null;
  kit_slug: string;
  season_start: number;
  season_end: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  colors: Array<string>;
  pattern: string;
  drawing: KitDrawing | null;
  username: string;
  display_name: string;
  photo: ShirtCard["photo"];
  likes: number;
  liked: boolean;
};

export function toCard(row: CardRow): ShirtCard {
  return {
    id: row.id,
    state: row.state,
    visibility: row.visibility,
    player: row.player,
    number: row.number,
    club: { name: row.club_name, slug: row.club_slug, country: row.club_country },
    kit: {
      slug: row.kit_slug,
      seasonStart: row.season_start,
      seasonEnd: row.season_end,
      kind: row.kind,
      maker: row.maker,
      sponsor: row.sponsor,
      colors: toColors(row.colors),
      pattern: toPattern(row.pattern),
      drawing: row.drawing,
    },
    photo: row.photo,
    owner: { username: row.username, displayName: row.display_name },
    likes: row.likes,
    likedByViewer: row.liked,
  };
}

/** Every shirt of one person that the viewer may see, newest first. */
export async function shirtsOf(ownerId: string, viewerId: string | null): Promise<Array<ShirtCard>> {
  const rows = await query<CardRow>(
    `select ${CARD_COLUMNS} from shirts s ${CARD_JOINS}
     where s.owner_id = $2 and ${VISIBLE_SHIRT} order by s.created_at desc`,
    [viewerId, ownerId],
  );
  return rows.map((row) => toCard(row));
}

type DetailRow = CardRow & {
  owner_id: string;
  kit_id: number;
  club_id: number;
  kit_status: ShirtDetail["kitStatus"];
  reference_url: string | null;
  size: string | null;
  condition: Condition | null;
  version: Version | null;
  is_signed: boolean;
  is_limited: boolean;
  long_sleeves: boolean;
  lends_photos: boolean;
  label_code: string | null;
  notes: string;
  price_cents: number | null;
  price_currency: string;
  bought_on: string | null;
  is_hidden: boolean;
  created_at: Date;
};

export async function getShirt(id: string, viewerId: string | null): Promise<ShirtDetail | null> {
  const [row, photos] = await Promise.all([
    queryOne<DetailRow>(
      `select ${CARD_COLUMNS}, s.owner_id, s.kit_id, k.club_id, k.status as kit_status, k.reference_url, s.size,
         s.condition, s.version, s.is_signed, s.is_limited, s.long_sleeves, s.lends_photos, s.label_code, s.notes, s.price_cents, s.price_currency,
         s.bought_on::text, s.hidden_at is not null as is_hidden, s.created_at
       from shirts s ${CARD_JOINS} where s.id = $2 and ${VISIBLE_SHIRT}`,
      [viewerId, id],
    ),
    query<{
      id: string;
      kind: PhotoKind;
      width: number;
      height: number;
      cutout_width: number | null;
      cutout_height: number | null;
      use_cutout: boolean;
    }>(
      `select id, kind, width, height, cutout_width, cutout_height, use_cutout from photos where shirt_id = $1
       order by array_position(array['front', 'back', 'detail', 'label'], kind), created_at`,
      [id],
    ),
  ]);
  if (row === null) {
    return null;
  }
  return {
    ...toCard(row),
    ownerId: row.owner_id,
    kitId: row.kit_id,
    clubId: row.club_id,
    kitStatus: row.kit_status,
    referenceUrl: row.reference_url,
    size: row.size,
    condition: row.condition,
    version: row.version,
    isSigned: row.is_signed,
    isLimited: row.is_limited,
    longSleeves: row.long_sleeves,
    lendsPhotos: row.owner_id === viewerId && row.lends_photos,
    labelCode: row.label_code,
    notes: row.notes,
    isHidden: row.is_hidden,
    createdAt: row.created_at,
    photos: photos.map((photo) => ({
      id: photo.id,
      kind: photo.kind,
      width: photo.width,
      height: photo.height,
      cutout:
        photo.cutout_width === null || photo.cutout_height === null
          ? null
          : { width: photo.cutout_width, height: photo.cutout_height },
      useCutout: photo.use_cutout,
    })),
    purchase:
      row.owner_id === viewerId
        ? { priceCents: row.price_cents, currency: row.price_currency, boughtOn: row.bought_on }
        : null,
  };
}
