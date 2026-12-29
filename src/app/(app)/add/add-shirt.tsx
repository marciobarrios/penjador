"use client";

import { SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { addShirt } from "@/actions/shirts";
import { FileDrop } from "@/components/app/file-drop";
import { useAction } from "@/components/app/use-action";
import { Hanger } from "@/components/shirt/hanger";
import { ShirtForm } from "@/components/shirt/shirt-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import { scanPhoto, uploadPhoto } from "@/lib/api";
import type { ErrorCode } from "@/lib/result";
import { photoUrl } from "@/lib/shirt";
import { emptyShirt, fromSuggestion } from "@/lib/shirt-form";
import type { FormPhoto } from "@/lib/shirt-form";
import type { Suggestion } from "@/server/identify";

type Step =
  | { name: "start" }
  | { name: "cutting" }
  | { name: "reading"; photo: FormPhoto }
  | { name: "form"; photo: FormPhoto | null; scan: { id: string; suggestion: Suggestion } | null };

export function AddShirt() {
  const t = useTranslations("shirt.add");
  const errors = useTranslations("common.errors");
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "start" });
  const { run, pending } = useAction();
  const showError = (error: ErrorCode) => toastManager.add({ type: "error", title: errors(error) });

  async function read(file: File) {
    setStep({ name: "cutting" });
    const uploaded = await uploadPhoto(file, "front");
    if (!uploaded.ok) {
      showError(uploaded.error);
      setStep({ name: "start" });
      return;
    }
    const { id, cutout } = uploaded.data;
    const photo: FormPhoto = { id, kind: "front", cutout, useCutout: cutout !== null };
    setStep({ name: "reading", photo });
    const scanned = await scanPhoto(id);
    if (!scanned.ok) {
      showError(scanned.error);
      setStep({ name: "form", photo, scan: null });
      return;
    }
    const { scanId, suggestion } = scanned.data;
    if (!suggestion.isShirt) {
      toastManager.add({ type: "warning", title: t("notShirt") });
    }
    setStep({ name: "form", photo, scan: { id: scanId, suggestion } });
  }

  if (step.name === "start") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        <FileDrop accept="image/*" hint={t("dropHint")} label={t("drop")} onFile={(file) => void read(file)} />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setStep({ name: "form", photo: null, scan: null })} variant="outline">
            {t("manual")}
          </Button>
          <p className="text-muted-foreground text-sm">{t("manualHint")}</p>
        </div>
      </div>
    );
  }

  const photo = step.name === "cutting" ? null : step.photo;
  const scan = step.name === "form" ? step.scan : null;
  const photos = photo === null ? [] : [photo];
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-4 sm:px-6 lg:grid-cols-2">
      {(photo !== null || step.name === "cutting") && (
        <div className="relative flex flex-col items-center lg:sticky lg:top-6 lg:self-start">
          <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-3" />
          <div className="hang-in flex w-full flex-col items-center" key={photo?.id ?? "empty"}>
            <Hanger className="h-20" />
            <div className="rail-shirt -mt-6 flex w-full justify-center">
              {photo === null ? (
                <Skeleton className="h-full w-2/3" />
              ) : (
                // oxlint-disable-next-line nextjs/no-img-element -- private, and already in the right size
                <img
                  alt=""
                  className="max-h-full max-w-full object-contain drop-shadow-md"
                  src={photoUrl(photo.id, photo.useCutout ? "cutout" : "full")}
                />
              )}
            </div>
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
              initial={scan === null ? { ...emptyShirt, photos } : fromSuggestion(scan.suggestion, photos)}
              onSubmit={(input) =>
                run(() => addShirt(input, scan?.id ?? null), {
                  success: t("added"),
                  onSuccess: ({ id }) => router.push(`/shirt/${id}`),
                })
              }
              pending={pending}
              submitLabel={t("submit")}
              suggestion={scan?.suggestion}
            >
              <Button onClick={() => setStep({ name: "start" })} variant="ghost">
                {t("newPhoto")}
              </Button>
            </ShirtForm>
          </>
        ) : (
          <div className="flex flex-col gap-4" role="status">
            <p className="text-lg">{step.name === "cutting" ? t("cutting") : t("reading")}</p>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-10 w-1/2" />
          </div>
        )}
      </div>
    </div>
  );
}
