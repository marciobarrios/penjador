"use client";

import { SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { addShirt } from "@/actions/shirts";
import { FileDrop } from "@/components/app/file-drop";
import { useAction } from "@/components/app/use-action";
import { Hung } from "@/components/shirt/hanger";
import { ShirtForm } from "@/components/shirt/shirt-form";
import { usePhotos } from "@/components/shirt/use-photos";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import { scanPhoto } from "@/lib/api";
import type { ErrorCode } from "@/lib/result";
import { photoUrl } from "@/lib/shirt";
import { emptyShirt, fromSuggestion } from "@/lib/shirt-form";
import type { ShirtValues } from "@/lib/shirt-form";
import type { Suggestion } from "@/server/identify";

type Step =
  | { name: "start" }
  | { name: "uploading" }
  | { name: "reading" }
  | { name: "form"; scan: { id: string; suggestion: Suggestion } | null };

export function AddShirt({ prefill }: { prefill?: ShirtValues }) {
  const t = useTranslations("shirt.add");
  const errors = useTranslations("common.errors");
  const router = useRouter();
  // Starting from a catalogue entry there is nothing to read: the form opens filled in.
  const [step, setStep] = useState<Step>(prefill === undefined ? { name: "start" } : { name: "form", scan: null });
  const { run, pending } = useAction();
  const photos = usePhotos([]);
  const showError = (error: ErrorCode) => toastManager.add({ type: "error", title: errors(error) });

  async function read(file: File) {
    photos.change(() => []);
    setStep({ name: "uploading" });
    const uploaded = await photos.upload(file, "front");
    if (!uploaded.ok) {
      showError(uploaded.error);
      setStep({ name: "start" });
      return;
    }
    setStep({ name: "reading" });
    // Meanwhile the shirt is being cut out.
    const scanned = await scanPhoto(uploaded.data.id);
    if (!scanned.ok) {
      showError(scanned.error);
      setStep({ name: "form", scan: null });
      return;
    }
    const { scanId, suggestion } = scanned.data;
    if (!suggestion.isShirt) {
      toastManager.add({ type: "warning", title: t("notShirt") });
    }
    setStep({ name: "form", scan: { id: scanId, suggestion } });
  }

  if (step.name === "start") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        <FileDrop accept="image/*" hint={t("dropHint")} label={t("drop")} onFile={(file) => void read(file)} />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setStep({ name: "form", scan: null })} variant="outline">
            {t("manual")}
          </Button>
          <p className="text-muted-foreground text-sm">{t("manualHint")}</p>
        </div>
      </div>
    );
  }

  const photo = photos.photos[0] ?? null;
  const cutout = photo?.useCutout === true ? photo.cutout : null;
  const shown = cutout ?? photo;
  const scan = step.name === "form" ? step.scan : null;
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-4 sm:px-6 lg:grid-cols-2">
      {(photo !== null || step.name === "uploading") && (
        <div className="relative flex flex-col items-center lg:sticky lg:top-6 lg:self-start">
          <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-3" />
          <div className="rail-single hang-in w-full" key={`${photo?.id}-${photo?.useCutout}`}>
            <Hung
              from={cutout === null ? "clip" : "shoulders"}
              ratio={shown === null ? 3 / 4 : shown.width / shown.height}
            >
              {photo === null ? (
                <Skeleton />
              ) : (
                // oxlint-disable-next-line nextjs/no-img-element -- private, and already in the right size
                <img
                  alt=""
                  className={cutout === null ? "border-4 border-white bg-white shadow-md" : "drop-shadow-md"}
                  src={photoUrl(photo.id, cutout === null ? "full" : "cutout")}
                />
              )}
            </Hung>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-5">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        {step.name === "form" ? (
          <>
            {scan !== null && (
              <p className="flex items-center gap-2 text-sm">
                <SparklesIcon aria-hidden="true" className="size-4 shrink-0" />
                {t("ai")}
              </p>
            )}
            <ShirtForm
              initial={scan === null ? (prefill ?? emptyShirt) : fromSuggestion(scan.suggestion)}
              onSubmit={(input) =>
                run(() => addShirt(input, scan?.id ?? null), {
                  success: t("added"),
                  onSuccess: ({ id }) => router.push(`/shirt/${id}`),
                })
              }
              pending={pending}
              photos={photos}
              submitLabel={t("submit")}
              suggestion={scan?.suggestion}
            >
              <Button
                onClick={() => {
                  photos.change(() => []);
                  setStep({ name: "start" });
                }}
                variant="ghost"
              >
                {t("newPhoto")}
              </Button>
            </ShirtForm>
          </>
        ) : (
          <div className="flex flex-col gap-4" role="status">
            <p className="text-lg">{step.name === "uploading" ? t("uploading") : t("reading")}</p>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-10 w-1/2" />
          </div>
        )}
      </div>
    </div>
  );
}
