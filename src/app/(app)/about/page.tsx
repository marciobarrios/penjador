import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LegalPage, LegalSection } from "@/components/app/legal-page";
import { SHIRT_PAGES_SITE } from "@/lib/shirt-page";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("legal.about"))("title") };
}

const linkTo = (href: string) =>
  function ExternalLink(chunks: ReactNode) {
    return (
      <a className="underline underline-offset-4" href={href} rel="noopener noreferrer" target="_blank">
        {chunks}
      </a>
    );
  };

export default async function AboutPage() {
  const t = await getTranslations("legal.about");
  return (
    <LegalPage intro={t("intro")} title={t("title")}>
      <LegalSection title={t("betaTitle")}>
        <p>{t("beta")}</p>
      </LegalSection>
      <LegalSection title={t("sourcesTitle")}>
        <p>{t.rich("wikidata", { link: linkTo("https://www.wikidata.org") })}</p>
        <p>{t.rich("wikipedia", { link: linkTo("https://www.wikipedia.org") })}</p>
        <p>{t.rich("shirts", { link: linkTo(SHIRT_PAGES_SITE) })}</p>
        <p>
          {t.rich("models", {
            u2net: linkTo("https://github.com/xuebinqin/U-2-Net"),
            isnet: linkTo("https://github.com/xuebinqin/DIS"),
          })}
        </p>
      </LegalSection>
      <LegalSection title={t("independentTitle")}>
        <p>{t("independent")}</p>
      </LegalSection>
    </LegalPage>
  );
}
