import { getTranslations } from "next-intl/server";
import { signOut } from "@/actions/account";
import { Button } from "@/components/ui/button";

export default async function SuspendedPage() {
  const [t, nav] = await Promise.all([getTranslations("auth.suspended"), getTranslations("common.nav")]);
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="font-extrabold text-4xl">{t("title")}</h1>
      <p className="text-muted-foreground">{t("body")}</p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          {nav("signOut")}
        </Button>
      </form>
    </div>
  );
}
