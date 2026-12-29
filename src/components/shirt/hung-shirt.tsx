import type { ShirtCard } from "@/lib/shirt";
import { Hung } from "./hanger";
import { ART_RATIO } from "./kit-art";
import { ShirtImage } from "./shirt-image";

/** A shirt on its hanger. The rail itself is a `rail-tube top-3` in the same container. */
export function HungShirt({
  shirt,
  size,
  eager,
}: {
  shirt: Pick<ShirtCard, "photo" | "club" | "kit">;
  size?: "card" | "full";
  eager?: boolean;
}) {
  const { photo } = shirt;
  return (
    <Hung
      from={photo === null ? "drawing" : photo.isCutout ? "shoulders" : "clip"}
      ratio={photo === null ? ART_RATIO : photo.width / photo.height}
    >
      <ShirtImage eager={eager} hanger shirt={shirt} size={size} />
    </Hung>
  );
}
