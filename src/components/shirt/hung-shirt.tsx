import { useTranslations } from "next-intl";
import { seasonLabel } from "@/lib/domain";
import type { ShirtCard } from "@/lib/shirt";
import { Hung } from "./hanger";
import { KitArt } from "./kit-art";

/**
 * A shirt on its hanger, always drawn: a photo has its own light and folds, and never looks hung. Photos lie flat in
 * `ShirtImage`. The rail itself is a `rail-tube top-3` in the same container.
 */
export function HungShirt({ shirt: { club, kit } }: { shirt: Pick<ShirtCard, "club" | "kit"> }) {
  const t = useTranslations("shirt.photo");
  const kinds = useTranslations("common.kind");
  return (
    <Hung>
      <KitArt
        className="drop-shadow-md"
        colors={kit.colors}
        hanger
        pattern={kit.pattern}
        title={t("drawing", {
          club: club.name,
          season: seasonLabel(kit.seasonStart, kit.seasonEnd),
          kind: kinds(kit.kind).toLowerCase(),
        })}
      />
    </Hung>
  );
}
