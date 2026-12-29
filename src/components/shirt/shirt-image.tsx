import { useTranslations } from "next-intl";
import { seasonLabel } from "@/lib/domain";
import { photoUrl } from "@/lib/shirt";
import type { ShirtCard } from "@/lib/shirt";
import { cn } from "@/lib/utils";
import { KitArt } from "./kit-art";

/** A shirt laid flat on white: cut out, as the photo it came in, or drawn when there is none. */
export function ShirtImage({
  shirt: { photo, club, kit },
  size = "card",
  eager = false,
  className,
}: {
  shirt: Pick<ShirtCard, "photo" | "club" | "kit">;
  size?: "card" | "full";
  eager?: boolean;
  className?: string;
}) {
  const t = useTranslations("shirt.photo");
  const kinds = useTranslations("common.kind");
  const words = {
    club: club.name,
    season: seasonLabel(kit.seasonStart, kit.seasonEnd),
    kind: kinds(kit.kind).toLowerCase(),
  };
  // On a card the label covers the bottom edge.
  const margin = size === "card" ? "px-4 pt-4 pb-8" : "p-6 sm:p-10";
  const isWhole = photo !== null && !photo.isCutout;
  return (
    <span className={cn("shirt-flat", size === "full" && ["photo-single", isWhole && "is-whole"], className)}>
      {photo === null ? (
        <span className={cn("flex size-full items-center justify-center", margin)}>
          <KitArt colors={kit.colors} pattern={kit.pattern} title={t("drawing", words)} />
        </span>
      ) : (
        // Next.js cannot optimize these: some are private, and they are stored in the right sizes already.
        // oxlint-disable-next-line nextjs/no-img-element
        <img
          alt={t("alt", words)}
          className={cn(
            "size-full",
            photo.isCutout && ["object-contain drop-shadow-sm", margin],
            isWhole && "object-cover",
          )}
          decoding="async"
          height={photo.height}
          loading={eager ? "eager" : "lazy"}
          src={photoUrl(photo.id, photo.isCutout ? (size === "card" ? "cutout-card" : "cutout") : size)}
          width={photo.width}
        />
      )}
    </span>
  );
}
