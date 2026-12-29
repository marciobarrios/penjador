import { EyeOffIcon, ImageOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { photoUrl } from "@/lib/shirt";
import type { AdminPhoto } from "@/server/admin/photos";

/** A small photo in a list. A private one is never asked for: a closed eye takes its place. */
export function Thumb({ photo, alt }: { photo: AdminPhoto; alt: string }) {
  const t = useTranslations("admin.photo");
  if (photo === null || photo === "private") {
    const Icon = photo === null ? ImageOffIcon : EyeOffIcon;
    const label = t(photo === null ? "none" : "private");
    return (
      <span
        aria-label={label}
        className="flex size-14 shrink-0 items-center justify-center rounded-md border border-dashed bg-muted text-muted-foreground"
        role="img"
        title={label}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
    );
  }
  return (
    <span className="flex size-14 shrink-0 items-center justify-center">
      {/* Next.js cannot optimize these: they are stored in the right sizes already. */}
      {/* oxlint-disable-next-line nextjs/no-img-element */}
      <img
        alt={alt}
        className="max-h-full max-w-full object-contain"
        height={56}
        loading="lazy"
        src={photoUrl(photo.id, photo.isCutout ? "cutout-card" : "card")}
        width={56}
      />
    </span>
  );
}
