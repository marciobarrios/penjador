import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Collection } from "@/components/shirt/collection";
import { Button } from "@/components/ui/button";
import { getSession } from "@/server/session";
import { shirtsOf } from "@/server/shirts";
import { Landing } from "./landing";

export default async function HomePage() {
  const session = await getSession();
  if (session.status === "no_profile") {
    redirect("/welcome");
  }
  if (session.status === "suspended") {
    redirect("/suspended");
  }
  if (session.status === "signed_out") {
    return <Landing />;
  }
  const { viewer } = session;
  const [t, shirts] = await Promise.all([getTranslations("common.nav"), shirtsOf(viewer.id, viewer.id)]);
  return (
    <div className="flex flex-col gap-4 pt-4">
      <h1 className="mx-auto w-full max-w-7xl px-4 font-extrabold text-4xl sm:px-6 sm:text-5xl">{t("rail")}</h1>
      <Collection isOwn shirts={shirts}>
        <Button render={<Link href="/add" />}>{t("add")}</Button>
      </Collection>
    </div>
  );
}
