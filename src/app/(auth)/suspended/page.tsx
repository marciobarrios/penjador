import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/actions/account";
import { DeleteAccount } from "@/components/app/delete-account";
import { ExportButton } from "@/components/app/export-button";
import { Button } from "@/components/ui/button";
import { getSession } from "@/server/session";

export default async function SuspendedPage() {
  const session = await getSession();
  if (session.status !== "suspended") {
    redirect("/");
  }
  const [t, nav] = await Promise.all([getTranslations("auth.suspended"), getTranslations("common.nav")]);
  return (
    <div className="flex flex-col items-start gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="font-extrabold text-4xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("body")}</p>
        <p className="text-muted-foreground">{t("data")}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <ExportButton />
        <DeleteAccount username={session.account.username} />
      </div>
      <form action={signOut}>
        <Button type="submit" variant="ghost">
          {nav("signOut")}
        </Button>
      </form>
    </div>
  );
}
