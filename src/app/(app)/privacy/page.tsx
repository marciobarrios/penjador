import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LegalList, LegalPage, LegalSection } from "@/components/app/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("legal.privacy"))("title") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("legal.privacy");
  return (
    <LegalPage intro={t("intro")} title={t("title")}>
      <LegalSection title={t("controllerTitle")}>
        {/* The name and contact are for the owner of the app to fill in, in messages/<locale>/legal.json. */}
        <p className="rounded-lg border-2 border-warning border-dashed bg-card p-4 font-semibold">
          {t("controllerTodo")}
        </p>
      </LegalSection>
      <LegalSection title={t("keepTitle")}>
        <LegalList
          items={[
            t("keep.account"),
            t("keep.profile"),
            t("keep.shirts"),
            t("keep.social"),
            t("keep.readings"),
            t("keep.limits"),
          ]}
        />
      </LegalSection>
      <LegalSection title={t("seeTitle")}>
        <LegalList items={[t("see.public"), t("see.price"), t("see.team"), t("see.studio")]} />
      </LegalSection>
      <LegalSection title={t("whoTitle")}>
        <LegalList items={[t("who.vercel"), t("who.neon"), t("who.ai")]} />
      </LegalSection>
      <LegalSection title={t("cookiesTitle")}>
        <p>{t("cookies")}</p>
      </LegalSection>
      <LegalSection title={t("rightsTitle")}>
        <LegalList
          items={[
            t("rights.change"),
            t.rich("rights.export", {
              link: (chunks) => (
                <Link className="underline underline-offset-4" href="/settings">
                  {chunks}
                </Link>
              ),
            }),
            t("rights.delete"),
            t("rights.ask"),
          ]}
        />
      </LegalSection>
    </LegalPage>
  );
}
