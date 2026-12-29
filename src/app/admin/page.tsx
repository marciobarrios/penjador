import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { DailyBars } from "@/components/admin/daily-bars";
import { Stat } from "@/components/admin/stat";
import { PageHeader } from "@/components/app/page-header";
import { Meter } from "@/components/ui/meter";
import { adminMetadata } from "@/server/admin/guard";
import { overview } from "@/server/admin/overview";
import type { Ratio } from "@/server/admin/overview";
import { requireAdmin } from "@/server/session";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("overview");

export default async function AdminPage() {
  await requireAdmin();
  const [t, format, data] = await Promise.all([getTranslations("admin.overview"), getFormatter(), overview()]);
  const share = ({ kept, of }: Ratio) => (of === 0 ? "–" : format.number(kept / of, { style: "percent" }));
  const keptHint = ({ kept, of }: Ratio) => (of === 0 ? t("noneSaved") : t("keptOf", { kept, of }));
  const series = [
    { key: "scans", days: data.days.map(({ day, scans }) => ({ day, value: scans })) },
    { key: "shirts", days: data.days.map(({ day, shirts }) => ({ day, value: shirts })) },
    { key: "people", days: data.days.map(({ day, people }) => ({ day, value: people })) },
  ] as const;
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat href="/admin/people" label={t("people")} value={format.number(data.people)} />
        <Stat label={t("shirts")} value={format.number(data.shirts)} />
        <Stat href="/admin/catalogue?status=pending" label={t("pending")} value={format.number(data.pendingKits)} />
        <Stat href="/admin/reports" label={t("reports")} value={format.number(data.openReports)} />
        <Stat
          hint={<Meter aria-label={t("scans")} max={data.scanLimit} value={Math.min(data.scans, data.scanLimit)} />}
          href="/admin/scans"
          label={t("scans")}
          value={t("ofLimit", { count: data.scans, limit: data.scanLimit })}
        />
        <Stat
          hint={t("costHint")}
          label={t("cost")}
          value={format.number(data.costUsd, { style: "currency", currency: "USD" })}
        />
        <Stat hint={keptHint(data.clubKept)} label={t("clubKept")} value={share(data.clubKept)} />
        <Stat hint={keptHint(data.seasonKept)} label={t("seasonKept")} value={share(data.seasonKept)} />
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="font-extrabold text-2xl">{t("lastDays")}</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {series.map(({ key, days }) => (
            <DailyBars
              days={days}
              key={key}
              title={t(`series.${key}`)}
              total={format.number(days.reduce((sum, { value }) => sum + value, 0))}
            />
          ))}
        </div>
      </section>
    </>
  );
}
