import { useTranslations } from "next-intl";
import { seasonLabel } from "@/lib/domain";
import { photoUrl } from "@/lib/shirt";
import type { ShirtCard } from "@/lib/shirt";
import { cn } from "@/lib/utils";
import { KitArt } from "./kit-art";

/** The shirt itself: cut out, as the photo it came in, or drawn when there is none. */
export function ShirtImage({
  shirt,
  size = "card",
  eager = false,
  hanger = false,
  className,
}: {
  shirt: Pick<ShirtCard, "photo" | "club" | "kit">;
  size?: "card" | "full";
  eager?: boolean;
  hanger?: boolean;
  className?: string;
}) {
  const t = useTranslations("shirt.photo");
  const kinds = useTranslations("common.kind");
  const { photo, club, kit } = shirt;
  const words = {
    club: club.name,
    season: seasonLabel(kit.seasonStart, kit.seasonEnd),
    kind: kinds(kit.kind).toLowerCase(),
  };
  if (photo === null) {
    return (
      <KitArt
        className={className}
        colors={kit.colors}
        hanger={hanger}
        pattern={kit.pattern}
        title={t("drawing", words)}
      />
    );
  }
  const variant = photo.isCutout ? (size === "card" ? "cutout-card" : "cutout") : size;
  return (
    // Next.js cannot optimize these: some are private, and they are stored in the right sizes already.
    // oxlint-disable-next-line nextjs/no-img-element
    <img
      alt={t("alt", words)}
      className={cn(
        "h-auto max-h-full w-auto max-w-full object-contain",
        photo.isCutout ? "drop-shadow-md" : "rounded-sm border-4 border-white bg-white shadow-md",
        className,
      )}
      decoding="async"
      height={photo.height}
      loading={eager ? "eager" : "lazy"}
      src={photoUrl(photo.id, variant)}
      width={photo.width}
    />
  );
}
