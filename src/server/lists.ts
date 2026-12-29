import "server-only";
import type { Visibility } from "@/lib/domain";
import type { ListDetail, ListSummary, ListChoice } from "@/lib/lists";
import type { ShirtCard } from "@/lib/shirt";
import { query, queryOne } from "./db";
import { CARD_COLUMNS, CARD_JOINS, toCard, VISIBLE_SHIRT } from "./shirts";
import type { CardRow } from "./shirts";
import { publicProfile } from "./visibility";

/** Lists the viewer ($1) may see, for queries that name the tables `l` (lists) and `o` (owner). */
export const VISIBLE_LIST = `(l.owner_id = $1 or (l.visibility = 'public' and ${publicProfile("o")}))`;

/** The shirts of list `l` that the viewer may see. */
const LIST_SHIRTS = `from list_shirts ls join shirts s on s.id = ls.shirt_id join profiles p on p.user_id = s.owner_id
  where ls.list_id = l.id and ${VISIBLE_SHIRT}`;

const COLUMNS = `l.id, l.title, l.description, l.visibility, l.hidden_at is not null as is_hidden, l.owner_id, o.username, o.display_name,
  (select count(*)::int ${LIST_SHIRTS}) as count`;
const JOINS = `from lists l join profiles o on o.user_id = l.owner_id`;

type Row = {
  id: string;
  title: string;
  description: string;
  visibility: Visibility;
  is_hidden: boolean;
  owner_id: string;
  username: string;
  display_name: string;
  count: number;
};

const toList = (row: Row): ListDetail => ({
  id: row.id,
  title: row.title,
  description: row.description,
  visibility: row.visibility,
  isHidden: row.is_hidden,
  ownerId: row.owner_id,
  owner: { username: row.username, displayName: row.display_name },
  count: row.count,
});

/** Adds the first few shirts of each list, to show what is in it. */
async function withCovers(rows: Array<Row>, viewerId: string | null): Promise<Array<ListSummary>> {
  if (rows.length === 0) {
    return [];
  }
  const covers = await query<CardRow & { list_id: string }>(
    `select * from (
       select ls.list_id, ${CARD_COLUMNS}, row_number() over (partition by ls.list_id order by ls.added_at desc) as n
       from list_shirts ls join shirts s on s.id = ls.shirt_id ${CARD_JOINS}
       where ls.list_id = any($2::uuid[]) and ${VISIBLE_SHIRT}
     ) x where n <= 4 order by n`,
    [viewerId, rows.map(({ id }) => id)],
  );
  return rows.map((row) => ({
    ...toList(row),
    covers: covers.filter((cover) => cover.list_id === row.id).map((cover) => toCard(cover)),
  }));
}

/** One person's lists, as far as the viewer may see them. */
export async function listsOf(ownerId: string, viewerId: string | null): Promise<Array<ListSummary>> {
  const rows = await query<Row>(
    `select ${COLUMNS} ${JOINS} where l.owner_id = $2 and ${VISIBLE_LIST} order by l.created_at desc`,
    [viewerId, ownerId],
  );
  return withCovers(rows, viewerId);
}

/** Other people's public lists with something in them, newest first. */
export async function recentLists(viewerId: string | null, limit = 24): Promise<Array<ListSummary>> {
  const rows = await query<Row>(
    `select ${COLUMNS} ${JOINS}
     where l.owner_id is distinct from $1 and l.visibility = 'public' and ${publicProfile("o")}
       and exists (select 1 ${LIST_SHIRTS})
     order by l.created_at desc limit $2`,
    [viewerId, limit],
  );
  return withCovers(rows, viewerId);
}

export async function getList(id: string, viewerId: string | null): Promise<ListDetail | null> {
  const row = await queryOne<Row>(`select ${COLUMNS} ${JOINS} where l.id = $2 and ${VISIBLE_LIST}`, [viewerId, id]);
  return row === null ? null : toList(row);
}

export async function listShirts(listId: string, viewerId: string | null): Promise<Array<ShirtCard>> {
  const rows = await query<CardRow>(
    `select ${CARD_COLUMNS} from list_shirts ls join shirts s on s.id = ls.shirt_id ${CARD_JOINS}
     where ls.list_id = $2 and ${VISIBLE_SHIRT} order by ls.added_at desc`,
    [viewerId, listId],
  );
  return rows.map((row) => toCard(row));
}

/** The viewer's own lists, and whether a shirt is in each. */
export async function listChoices(viewerId: string, shirtId: string): Promise<Array<ListChoice>> {
  return query<ListChoice>(
    `select l.id, l.title, l.visibility,
       exists (select 1 from list_shirts ls where ls.list_id = l.id and ls.shirt_id = $2) as "hasShirt"
     from lists l where l.owner_id = $1 order by l.created_at desc`,
    [viewerId, shirtId],
  );
}
