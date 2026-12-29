"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";
import { useAction } from "@/components/app/use-action";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ButtonProps } from "@/components/ui/button";
import type { Result } from "@/lib/result";

/** A destructive action that explains its consequences before running. */
export function ConfirmButton({
  title,
  description,
  confirm,
  success,
  action,
  onSuccess,
  children,
  ...button
}: {
  title: string;
  description: string;
  confirm: string;
  success?: string;
  action: () => Promise<Result>;
  onSuccess?: () => void;
  children: ReactNode;
} & Pick<ButtonProps, "variant" | "size" | "aria-label" | "disabled">) {
  const t = useTranslations("common.actions");
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger render={<Button {...button} />}>{children}</AlertDialogTrigger>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>{t("cancel")}</AlertDialogClose>
          <Button
            loading={pending}
            onClick={() => {
              run(action, {
                success,
                onSuccess: () => {
                  setOpen(false);
                  onSuccess?.();
                },
              });
            }}
            variant="destructive"
          >
            {confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
