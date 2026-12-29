"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { deleteShirt, updateShirt } from "@/actions/shirts";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useAction } from "@/components/app/use-action";
import { ShirtForm } from "@/components/shirt/shirt-form";
import { usePhotos } from "@/components/shirt/use-photos";
import type { ShirtDetail } from "@/lib/shirt";
import { fromShirt } from "@/lib/shirt-form";

export function EditShirt({ shirt }: { shirt: ShirtDetail }) {
  const t = useTranslations("shirt");
  const actions = useTranslations("common.actions");
  const router = useRouter();
  const { run, pending } = useAction();
  const photos = usePhotos(shirt.photos);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4">
      <h1 className="font-extrabold text-5xl">{t("edit.title")}</h1>
      <ShirtForm
        initial={fromShirt(shirt)}
        onSubmit={(input) =>
          run(() => updateShirt(shirt.id, input), {
            success: t("edit.saved"),
            onSuccess: () => router.push(`/shirt/${shirt.id}`),
          })
        }
        pending={pending}
        photos={photos}
        submitLabel={actions("save")}
      >
        <ConfirmButton
          action={() => deleteShirt(shirt.id)}
          confirm={actions("delete")}
          description={t("edit.deleteBody")}
          onSuccess={() => router.push("/")}
          success={t("edit.deleted")}
          title={t("edit.deleteTitle")}
          variant="destructive-outline"
        >
          {actions("delete")}
        </ConfirmButton>
      </ShirtForm>
    </div>
  );
}
