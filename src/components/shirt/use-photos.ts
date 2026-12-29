"use client";

import { useState } from "react";
import { cutPhoto, uploadPhoto } from "@/lib/api";
import type { PhotoKind } from "@/lib/domain";
import { ok } from "@/lib/result";
import type { Result } from "@/lib/result";
import type { FormPhoto } from "@/lib/shirt-form";

export type Photos = {
  photos: ReadonlyArray<FormPhoto>;
  change: (update: (photos: ReadonlyArray<FormPhoto>) => ReadonlyArray<FormPhoto>) => void;
  upload: (file: File, kind: PhotoKind) => Promise<Result<FormPhoto>>;
};

/** The photos of a form. Each one shows as soon as it is uploaded, and its cutout replaces it when it is ready. */
export function usePhotos(initial: ReadonlyArray<FormPhoto>): Photos {
  const [photos, change] = useState(initial);

  async function cut(id: string) {
    const result = await cutPhoto(id);
    const cutout = result.ok ? result.data : null;
    change((current) =>
      current.map((photo) =>
        photo.id === id ? { ...photo, cutout, useCutout: cutout !== null, isCutting: false } : photo,
      ),
    );
  }

  async function upload(file: File, kind: PhotoKind): Promise<Result<FormPhoto>> {
    const result = await uploadPhoto(file, kind);
    if (!result.ok) {
      return result;
    }
    const isCutting = kind === "front" || kind === "back";
    const photo: FormPhoto = { id: result.data.id, kind, cutout: null, useCutout: false, isCutting };
    change((current) => [...current, photo]);
    if (isCutting) {
      void cut(photo.id);
    }
    return ok(photo);
  }

  return { photos, change, upload };
}
