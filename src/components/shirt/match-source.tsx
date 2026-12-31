import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { seasonLabel } from "@/lib/domain";
import type { Source } from "@/server/match-shirt";

const link = (href: string, children: ReactNode) => (
  <a className="font-medium underline underline-offset-4" href={href} rel="noopener noreferrer" target="_blank">
    {children}
    <ExternalLinkIcon aria-hidden="true" className="ms-1 inline size-3.5 align-text-bottom" />
  </a>
);

/** Where the season and the kind come from, with a way to check it. */
export function MatchSource({ source }: { source: Source }) {
  const t = useTranslations("shirt.source");
  return (
    <p className="rounded-lg bg-muted px-3 py-2 text-sm">
      {source.from === "catalogue" && t("catalogue")}
      {source.from === "photos" &&
        t.rich("photos", {
          season: seasonLabel(source.start, source.end),
          link: (chunks) => link(source.url, chunks),
        })}
      {source.from === "web" && (
        <>
          {t("web")}{" "}
          {source.urls.map((url, index) => (
            <span key={url}>
              {index > 0 && " · "}
              {link(url, new URL(url).hostname.replace(/^www\./, ""))}
            </span>
          ))}
        </>
      )}
    </p>
  );
}
