"use client";

import { ImagePlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { OptionSelect } from "@/components/app/option-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toastManager } from "@/components/ui/toast";
import { uploadPhoto } from "@/lib/api";
import { PHOTO_KINDS } from "@/lib/domain";
import type { PhotoKind } from "@/lib/domain";
import { photoUrl } from "@/lib/shirt";
import type { FormPhoto } from "@/lib/shirt-form";

const MAX = 8;

export function PhotoEditor({
  photos,
  onChange,
}: {
  photos: ReadonlyArray<FormPhoto>;
  onChange: (update: (photos: Array<FormPhoto>) => Array<FormPhoto>) => void;
}) {
  const t = useTranslations("shirt");
  const errors = useTranslations("common.errors");
  const [kind, setKind] = useState<PhotoKind>(photos.length === 0 ? "front" : "back");
  const [isUploading, setIsUploading] = useState(false);

  async function add(file: File) {
    setIsUploading(true);
    const result = await uploadPhoto(file, kind);
    setIsUploading(false);
    if (!result.ok) {
      toastManager.add({ type: "error", title: errors(result.error) });
      return;
    }
    const { id, cutout } = result.data;
    onChange((current) => [...current, { id, kind, cutout, useCutout: cutout !== null }]);
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((photo) => (
          <li className="flex flex-col gap-2" key={photo.id}>
            <span className="relative flex aspect-square items-center justify-center rounded-lg bg-muted p-2">
              {/* oxlint-disable-next-line nextjs/no-img-element -- private, and already in the right size */}
              <img
                alt={t(`photo.kind.${photo.kind}`)}
                className="max-h-full max-w-full object-contain"
                src={photoUrl(photo.id, photo.useCutout ? "cutout-card" : "card")}
              />
              <Button
                aria-label={t("form.removePhoto")}
                className="absolute top-1.5 right-1.5"
                onClick={() => onChange((current) => current.filter(({ id }) => id !== photo.id))}
                size="icon-xs"
                variant="outline"
              >
                <XIcon />
              </Button>
            </span>
            <span className="text-sm">{t(`photo.kind.${photo.kind}`)}</span>
            {photo.cutout !== null && (
              <Label className="font-normal">
                <Switch
                  checked={photo.useCutout}
                  onCheckedChange={(useCutout) =>
                    onChange((current) =>
                      current.map((other) => (other.id === photo.id ? { ...other, useCutout } : other)),
                    )
                  }
                />
                {t("form.useCutout")}
              </Label>
            )}
          </li>
        ))}
      </ul>
      {photos.length < MAX && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <OptionSelect
              label={t("form.photoKind")}
              onChange={setKind}
              options={PHOTO_KINDS.map((value) => ({ value, label: t(`photo.kind.${value}`) }))}
              value={kind}
            />
          </div>
          <Button disabled={isUploading} render={<label />} variant="outline">
            {isUploading ? <Spinner /> : <ImagePlusIcon />}
            {t("form.addPhoto")}
            <input
              accept="image/*"
              className="sr-only"
              disabled={isUploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file !== undefined) {
                  void add(file);
                }
              }}
              type="file"
            />
          </Button>
        </div>
      )}
    </div>
  );
}
