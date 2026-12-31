"use client";

import { SearchIcon, SparklesIcon } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";
import { addShirt } from "@/actions/shirts";
import { FileDrop } from "@/components/app/file-drop";
import { useAction } from "@/components/app/use-action";
import { KitPicture } from "@/components/shirt/shirt-image";
import { ShirtForm } from "@/components/shirt/shirt-form";
import { usePhotos } from "@/components/shirt/use-photos";
import { useSaved } from "@/components/shirt/use-saved";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import { scanPhoto } from "@/lib/api";
import type { KitDrawing } from "@/lib/drawing";
import type { ErrorCode } from "@/lib/result";
import { photoUrl } from "@/lib/shirt";
import { emptyShirt, fromSuggestion } from "@/lib/shirt-form";
import type { ShirtValues } from "@/lib/shirt-form";
import { cn } from "@/lib/utils";
import type { Suggestion } from "@/server/identify";

type Step =
  | { name: "start" }
  | { name: "uploading" }
  | { name: "reading" }
  | { name: "form"; scan: { id: string; suggestion: Suggestion } | null };

/** What the catalogue answered to a search. */
export type Search = {
  q: string;
  hasFound: boolean;
  results: ReactNode;
  /** The team and the season that were searched for, to fill them in by hand without writing them again. */
  guess: ShirtValues;
};

export function AddShirt({
  prefill,
  drawing = null,
  search,
}: {
  prefill?: ShirtValues;
  /** The picture of the catalogue entry it starts from. */
  drawing?: KitDrawing | null;
  search?: Search;
}) {
  const t = useTranslations("shirt.add");
  const errors = useTranslations("common.errors");
  const router = useRouter();
  // Starting from a catalogue entry there is nothing to read: the form opens filled in.
  const [step, setStep] = useState<Step>(prefill === undefined ? { name: "start" } : { name: "form", scan: null });
  const { run, pending } = useAction();
  const showSaved = useSaved();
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
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-4">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        <Form action="/add" className="flex flex-col gap-3" role="search">
          <label className="font-bold text-2xl" htmlFor="kit-search">
            {t("search")}
          </label>
          <div className="flex gap-2">
            <Input
              defaultValue={search?.q}
              id="kit-search"
              maxLength={80}
              name="q"
              placeholder={t("searchPlaceholder")}
              required
              size="lg"
              type="search"
            />
            <Button aria-label={t("find")} size="lg" type="submit">
              <SearchIcon />
              <span className="hidden sm:inline">{t("find")}</span>
            </Button>
          </div>
        </Form>
        {search?.results}
        <section className="flex flex-col gap-3">
          <h2 className="font-bold text-2xl">
            {search === undefined ? t("orPhoto") : search.hasFound ? t("notFound") : t("missingBody")}
          </h2>
          <FileDrop accept="image/*" hint={t("dropHint")} label={t("drop")} onFile={(file) => void read(file)} />
        </section>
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
  const scan = step.name === "form" ? step.scan : null;
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-4 sm:px-6 lg:grid-cols-2">
      {photo === null && step.name === "form" && drawing !== null && (
        <div className="relative flex flex-col items-center lg:sticky lg:top-6 lg:self-start">
          <span className="shirt-flat photo-single p-6 sm:p-10">
            <KitPicture alt="" drawing={drawing} eager isSmall={false} />
          </span>
        </div>
      )}
      {(photo !== null || step.name === "uploading") && (
        <div className="relative flex flex-col items-center lg:sticky lg:top-6 lg:self-start">
          <span
            className={cn("shirt-flat photo-single", photo?.useCutout === false && "is-whole")}
            key={`${photo?.id}-${photo?.useCutout}`}
          >
            {photo === null ? (
              <Skeleton className="size-full" />
            ) : (
              // oxlint-disable-next-line nextjs/no-img-element -- private, and already in the right size
              <img
                alt=""
                className={cn("size-full object-contain", photo.useCutout && "p-6 drop-shadow-sm sm:p-10")}
                src={photoUrl(photo.id, photo.useCutout ? "cutout" : "full")}
              />
            )}
          </span>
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
              initial={scan === null ? (prefill ?? search?.guess ?? emptyShirt) : fromSuggestion(scan.suggestion)}
              onSubmit={(input) =>
                run(() => addShirt(input, scan?.id ?? null), {
                  onSuccess: ({ id, kit }) => {
                    showSaved(t("added"), kit);
                    router.push(`/shirt/${id}`);
                  },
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
                {t(scan === null ? "back" : "newPhoto")}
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
