import { getTranslations } from "next-intl/server";
import { toCsv } from "@/lib/csv";
import { seasonLabel } from "@/lib/domain";
import { exportRows } from "@/server/account";
import { withAccount } from "@/server/http";
import { siteUrl } from "@/server/site";

/** The person's own collection as a spreadsheet, in their language. */
export async function GET() {
  return withAccount(async (account) => {
    const [t, common, rows] = await Promise.all([
      getTranslations("settings.csv"),
      getTranslations("common"),
      exportRows(account.id),
    ]);
    const header = [
      t("state"),
      t("club"),
      t("country"),
      t("season"),
      t("kind"),
      t("maker"),
      t("sponsor"),
      t("player"),
      t("number"),
      t("size"),
      t("condition"),
      t("version"),
      t("signed"),
      t("limited"),
      t("longSleeves"),
      t("labelCode"),
      t("notes"),
      t("price"),
      t("currency"),
      t("boughtOn"),
      t("visibility"),
      t("added"),
      t("link"),
    ];
    const body = rows.map((shirt) => [
      common(`state.${shirt.state}`),
      shirt.club,
      shirt.country,
      seasonLabel(shirt.season_start, shirt.season_end),
      common(`kind.${shirt.kind}`),
      shirt.maker,
      shirt.sponsor,
      shirt.player,
      shirt.number,
      shirt.size,
      shirt.condition === null ? null : common(`condition.${shirt.condition}`),
      shirt.version === null ? null : common(`version.${shirt.version}`),
      shirt.is_signed ? t("yes") : t("no"),
      shirt.is_limited ? t("yes") : t("no"),
      shirt.long_sleeves ? t("yes") : t("no"),
      shirt.label_code,
      shirt.notes,
      shirt.price_cents === null ? null : shirt.price_cents / 100,
      shirt.price_cents === null ? null : shirt.price_currency,
      shirt.bought_on,
      common(`visibility.${shirt.visibility}`),
      shirt.created_at.toISOString().slice(0, 10),
      `${siteUrl()}/shirt/${shirt.id}`,
    ]);
    return new Response(toCsv([header, ...body]), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="penjador-${account.username}.csv"`,
        "cache-control": "private, no-store",
      },
    });
  });
}
