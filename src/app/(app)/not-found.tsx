import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Hanger } from "@/components/shirt/hanger";
import { Button } from "@/components/ui/button";

/** Inside the app, with its header: what is private and what never existed look the same. */
export default async function NotFound() {
  const [t, nav] = await Promise.all([getTranslations("common.notFound"), getTranslations("common.nav")]);
  return (
    <div className="relative flex flex-1 flex-col items-center gap-3 pt-16 text-center">
      <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-19" />
      <div className="hang-in relative w-48">
        <Hanger className="h-24" />
      </div>
      <h1 className="px-4 font-extrabold text-4xl">{t("title")}</h1>
      <p className="px-4 text-muted-foreground">{t("body")}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button render={<Link href="/" />}>{t("home")}</Button>
        <Button render={<Link href="/explore" />} variant="outline">
          {nav("explore")}
        </Button>
      </div>
    </div>
  );
}
