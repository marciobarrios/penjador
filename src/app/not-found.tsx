import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Hanger } from "@/components/shirt/hanger";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations("common.notFound");
  return (
    <div className="relative flex min-h-dvh flex-col items-center gap-3 pt-24 text-center">
      <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-27" />
      <div className="hang-in relative w-48">
        <Hanger className="h-24" />
      </div>
      <h1 className="font-extrabold text-4xl">{t("title")}</h1>
      <p className="px-4 text-muted-foreground">{t("body")}</p>
      <Button className="mt-3" render={<Link href="/" />}>
        {t("home")}
      </Button>
    </div>
  );
}
