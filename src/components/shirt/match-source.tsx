import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { seasonLabel } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import type { Lookalike, Source } from "@/server/match-shirt";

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
      {source.from === "catalogue" && t("catalogue", { season: seasonLabel(source.start, source.end) })}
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

/** The others that look like it, with a photo to compare, in case the one that was found is wrong. */
export function Lookalikes({
  lookalikes,
  onChoose,
}: {
  lookalikes: ReadonlyArray<Lookalike>;
  onChoose: (lookalike: Lookalike) => void;
}) {
  const t = useTranslations("shirt.source");
  const kinds = useTranslations("common.kind");
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-muted-foreground">{t("lookalikes")}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {lookalikes.map((lookalike) => (
          <li className="flex items-center gap-2" key={`${lookalike.season}-${lookalike.kind}-${lookalike.url}`}>
            <Button onClick={() => onChoose(lookalike)} size="xs" type="button" variant="outline">
              {`${seasonLabel(lookalike.season, lookalike.end)} · ${kinds(lookalike.kind)}`}
            </Button>
            {lookalike.url !== null && link(lookalike.url, t("photo"))}
          </li>
        ))}
      </ul>
    </div>
  );
}
