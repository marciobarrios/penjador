import { useTranslations } from "next-intl";
import { seasonLabel } from "@/lib/domain";
import { DEFAULT_TECHNIQUE, drawingUrl, pictureFile } from "@/lib/drawing";
import type { KitDrawing } from "@/lib/drawing";
import { photoUrl } from "@/lib/shirt";
import type { ShirtCard } from "@/lib/shirt";
import { cn } from "@/lib/utils";
import { KitArt } from "./kit-art";

/** The approved picture the studio made of a shirt. */
export function KitPicture({
  drawing,
  alt,
  isSmall = true,
  eager = false,
  className,
}: {
  drawing: KitDrawing;
  alt: string;
  isSmall?: boolean;
  eager?: boolean;
  className?: string;
}) {
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- stored in the right sizes already
    <img
      alt={alt}
      className={cn("size-full object-contain drop-shadow-sm", className)}
      decoding="async"
      height={isSmall ? 500 : 1400}
      loading={eager ? "eager" : "lazy"}
      src={drawingUrl(pictureFile(drawing.id, drawing.version, DEFAULT_TECHNIQUE, isSmall))}
      width={isSmall ? 500 : 1400}
    />
  );
}

/** A shirt laid flat on white: cut out, as the photo it came in, or drawn when there is none. */
export function ShirtImage({
  shirt: { photo: own, club, kit },
  isDrawn = false,
  size = "card",
  eager = false,
  className,
}: {
  shirt: Pick<ShirtCard, "photo" | "club" | "kit">;
  /** Leaves the photo out, so that a whole collection looks alike. */
  isDrawn?: boolean;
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
  const photo = isDrawn ? null : own;
  // On a card the label covers the bottom edge.
  const margin = size === "card" ? "px-4 pt-4 pb-8" : "p-6 sm:p-10";
  const isWhole = photo !== null && !photo.isCutout;
  return (
    <span className={cn("shirt-flat", size === "full" && ["photo-single", isWhole && "is-whole"], className)}>
      {photo === null ? (
        <span className={cn("flex size-full items-center justify-center", margin)}>
          {kit.drawing === null ? (
            <KitArt colors={kit.colors} pattern={kit.pattern} title={t("drawing", words)} />
          ) : (
            <KitPicture alt={t("drawing", words)} drawing={kit.drawing} eager={eager} isSmall={size === "card"} />
          )}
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
